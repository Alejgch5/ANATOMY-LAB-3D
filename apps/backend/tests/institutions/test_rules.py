"""Reglas y errores de la plataforma universitaria (ADR 0045, 0046 y 0047). Todo es FICTICIO."""

from datetime import timedelta

import pytest
from django.core import mail
from django.core.exceptions import ValidationError
from django.utils import timezone

from apps.accounts.roles import RoleCode
from apps.accounts.services import assign_role
from apps.institutions import courses as services
from apps.institutions import membership
from apps.institutions.choices import CourseItemKind, InvitationStatus, ResultsVisibility
from apps.institutions.errors import ConflictError, ForbiddenError, InvalidDataError
from apps.institutions.models import (
    CourseItem,
    Enrollment,
    Institution,
    Invitation,
    Membership,
    normalize_join_code,
)
from apps.institutions.tasks import send_invitation_email
from tests.anatomy.factories import publish
from tests.assessments.factories import make_lab
from tests.institutions.factories import (
    client_for,
    make_campus,
    make_course,
    make_module,
    make_user,
)
from tests.learning.factories import make_tour, make_world

pytestmark = pytest.mark.django_db


@pytest.fixture
def campus():
    return make_campus()


@pytest.fixture
def course(campus):
    return make_course(campus)


@pytest.fixture
def tour(editor, reviewer):
    world = make_world(editor, reviewer)
    return publish(make_tour(world, slug="recorrido-ficticio"), editor, reviewer)


# --- Modelos ---------------------------------------------------------------------------------


def test_institutions_normalise_their_country_and_domains() -> None:
    institution = Institution(
        name="[FICTICIO] U",
        country=" es ",
        email_domains=["@Universidad.Example.com", "universidad.example.com"],
    )
    institution.clean()
    assert institution.country == "ES"
    assert institution.email_domains == ["universidad.example.com"]
    assert institution.allows_email("ana@alumnos.universidad.example.com")
    assert not institution.allows_email("ana@otra.example.com")
    with pytest.raises(ValidationError):
        Institution(name="x", country="ESP").clean()
    with pytest.raises(ValidationError):
        Institution(name="x", email_domains=["no es un dominio"]).clean()


def test_invitation_states(campus) -> None:
    now = timezone.now()
    invitation = Invitation(
        institution=campus.institution,
        email="a@example.com",
        role="STUDENT",
        expires_at=now + timedelta(days=1),
    )
    assert invitation.status(now) == InvitationStatus.PENDING
    assert invitation.status(now + timedelta(days=2)) == InvitationStatus.EXPIRED
    invitation.revoked_at = now
    assert invitation.status(now) == InvitationStatus.REVOKED
    invitation.declined_at = now
    assert invitation.status(now) == InvitationStatus.DECLINED
    invitation.accepted_at = now
    assert invitation.status(now) == InvitationStatus.ACCEPTED


def test_course_item_rules(campus, course, tour) -> None:
    module = make_module(course, campus.teacher)
    now = timezone.now()
    item = CourseItem(
        module=module,
        kind=CourseItemKind.ACTIVITY,
        activity_id=tour.pk,
        available_from=now,
        due_at=now - timedelta(hours=1),
        results_visibility=ResultsVisibility.AFTER_CLOSE,
    )
    with pytest.raises(ValidationError) as error:
        item.clean()
    assert {"due_at", "results_visibility"} <= set(error.value.message_dict)
    item = CourseItem(
        module=module, kind=CourseItemKind.ACTIVITY, available_from=now + timedelta(hours=1)
    )
    assert not item.is_open(now)
    assert item.is_open(now + timedelta(hours=2))
    assert normalize_join_code(" ab cd-ef 23 ") == "ABCDEF23"


# --- Membresías e invitaciones -----------------------------------------------------------------


def test_membership_errors(campus) -> None:
    with pytest.raises(InvalidDataError):
        membership.invite(campus.admin, campus.institution, "a@example.com", "EDITOR")
    with pytest.raises(InvalidDataError):
        membership.set_roles(campus.admin, campus.institution, campus.teacher, set())
    with pytest.raises(InvalidDataError):
        membership.set_roles(campus.admin, campus.institution, campus.teacher, {"EDITOR"})
    with pytest.raises(ConflictError):
        membership.set_roles(campus.admin, campus.institution, campus.outsider, {"STUDENT"})
    with pytest.raises(ConflictError):
        membership.remove_member(campus.admin, campus.institution, campus.outsider)
    invitation = membership.invite(
        campus.admin, campus.institution, campus.outsider.email, "STUDENT"
    )
    membership.revoke_invitation(campus.admin, invitation)
    with pytest.raises(ConflictError):
        membership.revoke_invitation(campus.admin, invitation)
    with pytest.raises(ConflictError):
        membership.decline_invitation(campus.outsider, invitation.pk)


def test_invitations_to_an_inactive_institution_cannot_be_accepted(campus) -> None:
    invitation = membership.invite(
        campus.admin, campus.institution, campus.outsider.email, "STUDENT"
    )
    campus.institution.is_active = False
    campus.institution.save()
    with pytest.raises(ConflictError):
        membership.accept_invitation(campus.outsider, invitation.pk)
    assert list(membership.pending_invitations(campus.outsider)) == []


def test_invitation_emails_skip_closed_invitations_and_unknown_languages(campus) -> None:
    invitation = membership.invite(
        campus.admin, campus.institution, campus.outsider.email, "STUDENT"
    )
    assert send_invitation_email(str(invitation.pk), "xx") is True
    assert mail.outbox[-1].to == [campus.outsider.email]
    membership.revoke_invitation(campus.admin, invitation)
    assert send_invitation_email(str(invitation.pk), "es") is False


def test_system_admins_see_and_manage_everything(campus, course) -> None:
    root = make_user("sistema.ficticio@example.com")
    assign_role(root, RoleCode.SYSTEM_ADMIN)
    client = client_for(root)
    other = Institution.objects.create(name="[FICTICIO] Otra", is_fictitious=True)
    names = [row["name"] for row in client.get("/api/v1/institutions/").json()]
    assert other.name in names
    assert client.get(f"/api/v1/institutions/{campus.institution.pk}/members/").status_code == 200
    assert client.get(f"/api/v1/courses/{course.pk}/gradebook/").status_code == 200


# --- Cursos: errores de los casos de uso --------------------------------------------------------


def test_course_service_errors(campus, course) -> None:
    services.join_course(campus.student, course.join_code)
    with pytest.raises(ConflictError):
        services.join_course(campus.teacher, course.join_code)
    with pytest.raises(ConflictError):
        services.leave_course(campus.outsider, course)
    # Docente de la institución, pero ya es estudiante del curso.
    Membership.objects.create(institution=campus.institution, user=campus.student, role="TEACHER")
    with pytest.raises(ConflictError):
        services.add_teacher(campus.admin, course, campus.student)
    assert services.add_teacher(campus.admin, course, campus.teacher).role == "TEACHER"
    with pytest.raises(ConflictError):
        services.remove_teacher(campus.admin, course, campus.outsider)
    other = make_course(campus, title="[FICTICIO] Otro")
    foreign_group = services.create_group(campus.teacher, other, "Grupo X")
    with pytest.raises(InvalidDataError):
        services.set_student_group(campus.teacher, course, campus.student.pk, foreign_group)
    with pytest.raises(InvalidDataError):
        services.create_group(campus.teacher, course, "  ")
    group = services.create_group(campus.teacher, course, "Grupo A")
    with pytest.raises(InvalidDataError):
        services.rename_group(campus.teacher, group, "")
    with pytest.raises(ForbiddenError):
        services.create_group(campus.student, course, "Grupo B")
    assert services.update_course(campus.teacher, course, {"title": course.title}) == course


def test_items_validate_groups_modules_and_kinds(campus, course, tour, editor, reviewer) -> None:
    make_lab(editor, reviewer)
    module = make_module(course, campus.teacher)
    other = make_course(campus, title="[FICTICIO] Otro")
    foreign = services.create_group(campus.teacher, other, "Grupo X")
    with pytest.raises(InvalidDataError):
        services.add_activity_item(
            campus.teacher, module, "TOUR", "recorrido-ficticio", {"groups": [foreign]}
        )
    item = services.add_activity_item(campus.teacher, module, "TOUR", "recorrido-ficticio", {})
    with pytest.raises(InvalidDataError):
        services.update_item(campus.teacher, item, {}, {"title": "x"})
    with pytest.raises(InvalidDataError):
        services.update_item(campus.teacher, item, {"module": make_module(other, campus.teacher)})
    services.join_course(campus.student, course.join_code)
    with pytest.raises(InvalidDataError):
        services.start_course_attempt(campus.student, item)


def test_items_move_between_modules_and_reorder(campus, course, tour) -> None:
    first = make_module(course, campus.teacher, "Bloque 1")
    second = make_module(course, campus.teacher, "Bloque 2")
    items = [
        services.add_activity_item(campus.teacher, first, "TOUR", "recorrido-ficticio", {})
        for _ in range(3)
    ]
    services.update_item(campus.teacher, items[2], {"position": 0})
    assert [row.pk for row in first.items.order_by("position")] == [
        items[2].pk,
        items[0].pk,
        items[1].pk,
    ]
    services.update_item(campus.teacher, items[0], {"module": second})
    assert list(second.items.values_list("pk", flat=True)) == [items[0].pk]
    services.update_module(
        campus.teacher, second, {"title": "Bloque 2 bis", "description": "Repaso"}
    )
    second.refresh_from_db()
    assert (second.title, second.description) == ("Bloque 2 bis", "Repaso")


def test_not_enough_content_is_reported(campus, course, editor, reviewer) -> None:
    make_lab(editor, reviewer)
    module = make_module(course, campus.teacher)
    item = services.add_assessment_item(
        campus.teacher,
        module,
        {
            "title": "[FICTICIO] Sin contenido",
            "kinds": ["RELATION"],
            "region_codes": ["abdomen"],
            "question_count": 50,
        },
        {},
    )
    services.join_course(campus.student, course.join_code)
    with pytest.raises(InvalidDataError) as error:
        services.start_course_attempt(campus.student, item)
    assert error.value.code == "not_enough_content"


# --- API: errores de datos -----------------------------------------------------------------------


def test_api_reports_unknown_references(campus, course, tour) -> None:
    teacher = client_for(campus.teacher)
    base = f"/api/v1/courses/{course.pk}"
    module = make_module(course, campus.teacher)
    unknown = "00000000-0000-0000-0000-000000000000"
    assert teacher.get(f"{base}/gradebook/", {"group": unknown}).status_code == 400
    response = teacher.post(
        f"{base}/items/",
        {
            "module": unknown,
            "kind": "ACTIVITY",
            "activity_kind": "TOUR",
            "activity_slug": "recorrido-ficticio",
        },
        format="json",
    )
    assert response.status_code == 400
    response = teacher.post(
        f"{base}/items/",
        {
            "module": str(module.pk),
            "kind": "ACTIVITY",
            "activity_kind": "TOUR",
            "activity_slug": "recorrido-ficticio",
            "groups": [unknown],
        },
        format="json",
    )
    assert response.status_code == 400
    assert (
        teacher.post(
            f"{base}/items/", {"module": str(module.pk), "kind": "ACTIVITY"}, format="json"
        ).status_code
        == 400
    )
    assert (
        teacher.post(
            f"{base}/items/", {"module": str(module.pk), "kind": "ASSESSMENT"}, format="json"
        ).status_code
        == 400
    )
    assert teacher.post(f"{base}/teachers/", {"user": unknown}).status_code == 400
    services.join_course(campus.student, course.join_code)
    response = teacher.patch(
        f"{base}/students/{campus.student.pk}/", {"group": unknown}, format="json"
    )
    assert response.status_code == 400
    item = services.add_activity_item(campus.teacher, module, "TOUR", "recorrido-ficticio", {})
    assert (
        teacher.patch(f"{base}/items/{item.pk}/", {"module": unknown}, format="json").status_code
        == 400
    )
    assert (
        teacher.patch(f"{base}/items/{item.pk}/", {"groups": [unknown]}, format="json").status_code
        == 400
    )
    response = teacher.patch(
        f"{base}/items/{item.pk}/", {"notes": "Leed antes la ficha."}, format="json"
    )
    assert response.json()["notes"] == "Leed antes la ficha."
    assert teacher.get(f"{base}/progress/").json() == []  # el docente no tiene progreso propio
    assert teacher.delete(f"{base}/modules/{module.pk}/").status_code == 204


def test_api_lists_and_csv_of_a_group(campus, course) -> None:
    teacher = client_for(campus.teacher)
    group = services.create_group(campus.teacher, course, "Grupo A")
    services.join_course(campus.student, course.join_code)
    Enrollment.objects.filter(user=campus.student).update(group=group)
    response = teacher.get(f"/api/v1/courses/{course.pk}/gradebook.csv", {"group": str(group.pk)})
    assert response.status_code == 200
    assert "alumna.ficticia@example.com" in response.content.decode("utf-8-sig")
    assert "calificaciones-ficticio-anatomia-i.csv" in response["Content-Disposition"]
    stats = teacher.get(f"/api/v1/courses/{course.pk}/statistics/", {"group": str(group.pk)}).json()
    assert stats["students"] == 1


def test_draft_and_archived_course_visibility(campus) -> None:
    from apps.institutions.choices import CourseStatus

    course = make_course(campus, status=CourseStatus.ACTIVE)
    services.join_course(campus.student, course.join_code)
    course.status = CourseStatus.ARCHIVED
    course.save()
    # Archivado: el estudiante lo sigue viendo (solo lectura).
    assert client_for(campus.student).get(f"/api/v1/courses/{course.pk}/").status_code == 200
    with pytest.raises(ConflictError):
        services.regenerate_join_code(campus.teacher, course)
