"""Instituciones, membresías e invitaciones (ADR 0045). Todo es FICTICIO."""

from datetime import timedelta

import pytest
from django.core import mail
from django.utils import timezone
from rest_framework.test import APIClient

from apps.core.models import AuditAction, AuditLog
from apps.institutions.choices import CourseRole, InstitutionRole
from apps.institutions.models import Enrollment, Institution, Invitation, Membership
from tests.institutions.factories import client_for, make_campus, make_course, make_user

pytestmark = pytest.mark.django_db

BASE = "/api/v1/institutions/"


@pytest.fixture
def campus():
    return make_campus()


def test_institutions_require_a_session(campus, bare_client) -> None:
    assert bare_client.get(BASE).status_code == 401


def test_each_user_sees_only_their_institutions_with_their_roles(campus) -> None:
    Institution.objects.create(name="[FICTICIO] Otra universidad", is_fictitious=True)
    response = client_for(campus.teacher).get(BASE)
    assert response.status_code == 200
    assert [row["name"] for row in response.json()] == [campus.institution.name]
    assert response.json()[0]["my_roles"] == ["TEACHER"]
    assert client_for(campus.outsider).get(BASE).json() == []
    detail = client_for(campus.outsider).get(f"{BASE}{campus.institution.pk}/")
    assert detail.status_code == 404


def test_fictitious_institutions_are_hidden_when_fictitious_content_is_off(
    campus, settings
) -> None:
    settings.ANATOMY_ALLOW_FICTITIOUS_CONTENT = False
    assert client_for(campus.teacher).get(BASE).json() == []


def test_only_the_institution_admin_sees_the_members(campus) -> None:
    url = f"{BASE}{campus.institution.pk}/members/"
    assert client_for(campus.teacher).get(url).status_code == 403
    response = client_for(campus.admin).get(url)
    assert response.status_code == 200
    rows = response.json()["results"]
    assert {row["user"]["email"]: row["roles"] for row in rows} == {
        campus.admin.email: ["INSTITUTION_ADMIN"],
        campus.teacher.email: ["TEACHER"],
    }
    filtered = client_for(campus.admin).get(url, {"role": "TEACHER", "search": "docente"})
    assert [row["user"]["email"] for row in filtered.json()["results"]] == [campus.teacher.email]


def test_an_invitation_is_sent_and_accepted_with_the_verified_email(
    campus, django_capture_on_commit_callbacks
) -> None:
    url = f"{BASE}{campus.institution.pk}/invitations/"
    admin = client_for(campus.admin)
    with django_capture_on_commit_callbacks(execute=True):
        response = admin.post(url, {"email": "Nueva.Docente@Example.com", "role": "TEACHER"})
    assert response.status_code == 201, response.json()
    assert response.json()["status"] == "PENDING"
    assert response.json()["email"] == "nueva.docente@example.com"
    assert len(mail.outbox) == 1
    assert mail.outbox[0].to == ["nueva.docente@example.com"]
    assert "/app/invitations" in mail.outbox[0].body
    assert campus.institution.name in mail.outbox[0].subject
    # Una segunda invitación igual no se crea mientras la primera esté abierta.
    assert (
        admin.post(url, {"email": "nueva.docente@example.com", "role": "TEACHER"}).json()["code"]
        == "already_invited"
    )

    # Sin verificar el correo no se ven ni se aceptan (prueba de identidad).
    unverified = make_user("nueva.docente@example.com", verified=False)
    client = client_for(unverified)
    listed = client.get(f"{BASE}invitations/")
    assert listed.status_code == 403
    assert listed.json()["code"] == "email_not_verified"
    invitation_id = response.json()["id"]
    refused = client.post(f"{BASE}invitations/{invitation_id}/accept/")
    assert refused.status_code == 403

    unverified.email_verified_at = timezone.now()
    unverified.save(update_fields=["email_verified_at"])
    assert [row["id"] for row in client.get(f"{BASE}invitations/").json()] == [invitation_id]
    accepted = client.post(f"{BASE}invitations/{invitation_id}/accept/")
    assert accepted.status_code == 200
    assert accepted.json()["my_roles"] == ["TEACHER"]
    assert Membership.objects.filter(
        user=unverified, institution=campus.institution, role="TEACHER"
    ).exists()
    assert client.post(f"{BASE}invitations/{invitation_id}/accept/").json()["code"] == (
        "invitation_closed"
    )
    assert AuditLog.objects.filter(
        action=AuditAction.ROLE_GRANTED, target_type="institutions.membership"
    ).exists()


def test_someone_else_cannot_accept_an_invitation(campus) -> None:
    invitation = client_for(campus.admin).post(
        f"{BASE}{campus.institution.pk}/invitations/",
        {"email": "destino.ficticio@example.com", "role": "INSTITUTION_ADMIN"},
    )
    response = client_for(campus.outsider).post(
        f"{BASE}invitations/{invitation.json()['id']}/accept/"
    )
    assert response.status_code == 409
    assert response.json()["code"] == "invitation_not_found"
    assert not Membership.objects.filter(user=campus.outsider).exists()


def test_invitations_can_be_declined_revoked_and_expire(campus) -> None:
    admin = client_for(campus.admin)
    url = f"{BASE}{campus.institution.pk}/invitations/"
    invited = make_user("invitada.ficticia@example.com")
    first = admin.post(url, {"email": invited.email, "role": "STUDENT"}).json()
    assert client_for(invited).post(f"{BASE}invitations/{first['id']}/decline/").status_code == 204
    second = admin.post(url, {"email": invited.email, "role": "STUDENT"}).json()
    assert admin.delete(f"{url}{second['id']}/").status_code == 204
    assert admin.get(url).json() == []
    third = admin.post(url, {"email": invited.email, "role": "STUDENT"}).json()
    Invitation.objects.filter(pk=third["id"]).update(expires_at=timezone.now() - timedelta(days=1))
    assert client_for(invited).get(f"{BASE}invitations/").json() == []
    # Una caducada deja paso a otra nueva.
    assert admin.post(url, {"email": invited.email, "role": "STUDENT"}).status_code == 201


def test_teachers_cannot_invite_and_existing_members_are_detected(campus) -> None:
    url = f"{BASE}{campus.institution.pk}/invitations/"
    assert (
        client_for(campus.teacher)
        .post(url, {"email": "x.ficticia@example.com", "role": "TEACHER"})
        .status_code
        == 403
    )
    response = client_for(campus.admin).post(
        url, {"email": campus.teacher.email, "role": "TEACHER"}
    )
    assert response.json()["code"] == "already_member"


def test_roles_change_without_leaving_the_institution_without_admin(campus) -> None:
    admin = client_for(campus.admin)
    member_url = f"{BASE}{campus.institution.pk}/members/"
    response = admin.patch(f"{member_url}{campus.admin.pk}/", {"roles": ["TEACHER"]}, format="json")
    assert response.status_code == 409
    assert response.json()["code"] == "last_admin"
    assert admin.delete(f"{member_url}{campus.admin.pk}/").json()["code"] == "last_admin"
    response = admin.patch(
        f"{member_url}{campus.teacher.pk}/",
        {"roles": ["TEACHER", "INSTITUTION_ADMIN"]},
        format="json",
    )
    assert response.json()["roles"] == ["TEACHER", "INSTITUTION_ADMIN"]
    # Ahora hay dos personas administradoras: la primera puede dejar de serlo.
    assert (
        admin.patch(
            f"{member_url}{campus.admin.pk}/", {"roles": ["TEACHER"]}, format="json"
        ).status_code
        == 200
    )


def test_losing_a_role_takes_the_person_out_of_the_courses(campus) -> None:
    course = make_course(campus)
    second = make_user("segunda.docente@example.com")
    Membership.objects.create(institution=campus.institution, user=second, role="TEACHER")
    Enrollment.objects.create(course=course, user=second, role=CourseRole.TEACHER)
    Enrollment.objects.create(course=course, user=campus.student, role=CourseRole.STUDENT)
    Membership.objects.create(institution=campus.institution, user=campus.student, role="STUDENT")
    admin = client_for(campus.admin)
    member_url = f"{BASE}{campus.institution.pk}/members/"
    admin.patch(f"{member_url}{second.pk}/", {"roles": ["STUDENT"]}, format="json")
    assert not Enrollment.objects.filter(course=course, user=second).exists()
    assert admin.delete(f"{member_url}{campus.student.pk}/").status_code == 204
    assert not Enrollment.objects.filter(course=course, user=campus.student).exists()
    assert not Membership.objects.filter(user=campus.student).exists()


def test_inactive_institutions_admit_no_changes(campus) -> None:
    campus.institution.is_active = False
    campus.institution.save()
    response = client_for(campus.admin).post(
        f"{BASE}{campus.institution.pk}/invitations/",
        {"email": "y.ficticia@example.com", "role": "TEACHER"},
    )
    assert response.status_code == 409
    assert response.json()["code"] == "institution_inactive"


def test_teachers_list_their_colleagues_to_build_courses(campus) -> None:
    url = f"{BASE}{campus.institution.pk}/teachers/"
    assert [row["email"] for row in client_for(campus.teacher).get(url).json()] == [
        campus.teacher.email
    ]
    Membership.objects.create(
        institution=campus.institution, user=campus.student, role=InstitutionRole.STUDENT
    )
    assert client_for(campus.student).get(url).status_code == 403


def test_courses_of_the_institution_and_their_creation(campus) -> None:
    url = f"{BASE}{campus.institution.pk}/courses/"
    created = client_for(campus.teacher).post(url, {"title": "[FICTICIO] Neuroanatomía"})
    assert created.status_code == 201, created.json()
    assert created.json()["my_role"] == "TEACHER"
    assert created.json()["status"] == "DRAFT"
    assert client_for(campus.admin).get(url).json()[0]["my_role"] is None
    Membership.objects.create(institution=campus.institution, user=campus.student, role="STUDENT")
    assert client_for(campus.student).post(url, {"title": "x"}).status_code == 403
    assert client_for(campus.student).get(url).status_code == 403


def test_institution_statistics_are_aggregated_and_for_admins(campus) -> None:
    make_course(campus)
    url = f"{BASE}{campus.institution.pk}/statistics/"
    assert client_for(campus.teacher).get(url).status_code == 403
    data = client_for(campus.admin).get(url).json()
    assert data["members"] == {"STUDENT": 0, "TEACHER": 1, "INSTITUTION_ADMIN": 1}
    assert data["courses"]["ACTIVE"] == 1
    assert data["per_course"][0]["students"] == 0
    assert "email" not in str(data)


def test_unknown_users_get_a_clean_error(campus) -> None:
    client = APIClient()
    assert client.get(f"{BASE}{campus.institution.pk}/members/").status_code == 401
