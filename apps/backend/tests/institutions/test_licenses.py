"""Licencia Institution (ADR 0050): solo lectura sin licencia, plazas e informe agregado."""

from datetime import timedelta

import pytest
from django.utils import timezone

from apps.institutions import courses as services
from apps.institutions import membership
from apps.institutions.errors import ConflictError, ForbiddenError
from apps.subscriptions.models import InstitutionLicense
from tests.institutions.factories import (
    client_for,
    make_campus,
    make_course,
    make_license,
    make_module,
)

pytestmark = pytest.mark.django_db


@pytest.fixture
def campus():
    return make_campus()


def expire_license(campus) -> None:
    InstitutionLicense.objects.filter(institution=campus.institution).update(
        ends_on=timezone.localdate() - timedelta(days=1),
        starts_on=timezone.localdate() - timedelta(days=60),
    )


def test_without_a_current_license_the_institution_is_read_only(campus) -> None:
    course = make_course(campus)
    module = make_module(course, campus.teacher)
    services.join_course(campus.student, course.join_code)
    expire_license(campus)
    admin = client_for(campus.admin)
    teacher = client_for(campus.teacher)
    student = client_for(campus.student)
    base = f"/api/v1/courses/{course.pk}"

    detail = admin.get(f"/api/v1/institutions/{campus.institution.pk}/").json()
    assert detail["licensed"] is False
    assert detail["license"] is None
    # Se sigue viendo todo (y el curso dice que está en solo lectura)...
    course_detail = teacher.get(f"{base}/")
    assert course_detail.status_code == 200
    assert course_detail.json()["licensed"] is False
    assert teacher.get(f"{base}/gradebook/").status_code == 200
    assert teacher.get(f"{base}/gradebook.csv").status_code == 200
    assert admin.get(f"/api/v1/institutions/{campus.institution.pk}/statistics/").status_code == 200
    assert student.get(f"{base}/progress/").status_code == 200
    # ...pero no se crea ni se avanza.
    checks = [
        admin.post(
            f"/api/v1/institutions/{campus.institution.pk}/invitations/",
            {"email": "nueva.ficticia@example.com", "role": "STUDENT"},
            format="json",
        ),
        admin.post(
            f"/api/v1/institutions/{campus.institution.pk}/courses/",
            {"title": "[FICTICIO] Otro"},
            format="json",
        ),
        teacher.patch(f"{base}/", {"title": "[FICTICIO] Nuevo título"}, format="json"),
        teacher.post(f"{base}/groups/", {"name": "Grupo Z"}, format="json"),
        teacher.post(f"{base}/modules/", {"title": "Bloque nuevo"}, format="json"),
        teacher.patch(f"{base}/modules/{module.pk}/", {"title": "Otro"}, format="json"),
        teacher.post(f"{base}/join-code/"),
    ]
    for response in checks:
        assert response.status_code == 403, response.content
        assert response.json()["code"] == "license_required"
    with pytest.raises(ForbiddenError):
        services.join_course(campus.outsider, course.join_code)
    # Limpiar sí: quitar estudiantes y salir del curso.
    assert teacher.delete(f"{base}/students/{campus.student.pk}/").status_code == 204


def test_accepting_invitations_and_roles_need_the_license(campus) -> None:
    invitation = membership.invite(
        campus.admin, campus.institution, campus.outsider.email, "STUDENT"
    )
    expire_license(campus)
    with pytest.raises(ForbiddenError):
        membership.accept_invitation(campus.outsider, invitation.pk)
    with pytest.raises(ForbiddenError):
        membership.set_roles(
            campus.admin, campus.institution, campus.teacher, {"TEACHER", "STUDENT"}
        )
    # Quitar personas sigue permitido.
    membership.remove_member(campus.admin, campus.institution, campus.teacher)


def test_seats_limit_students_and_teachers() -> None:
    campus = make_campus(licensed=False)
    make_license(campus.institution, max_students=1, max_teachers=1)
    course = make_course(campus)
    services.join_course(campus.student, course.join_code)
    services.join_course(campus.student, course.join_code)  # ya tiene plaza: no cuenta dos veces
    with pytest.raises(ConflictError) as error:
        services.join_course(campus.outsider, course.join_code)
    assert error.value.code == "seats_exhausted"
    invitation = membership.invite(
        campus.admin, campus.institution, campus.outsider.email, "TEACHER"
    )
    with pytest.raises(ConflictError):
        membership.accept_invitation(campus.outsider, invitation.pk)
    with pytest.raises(ConflictError):
        membership.set_roles(
            campus.admin, campus.institution, campus.admin, {"INSTITUTION_ADMIN", "TEACHER"}
        )

    detail = client_for(campus.admin).get(f"/api/v1/institutions/{campus.institution.pk}/").json()
    assert detail["licensed"] is True
    assert detail["license"]["max_students"] == 1
    assert detail["license"]["students"] == 1
    assert detail["license"]["teachers"] == 1
    assert detail["license"]["includes_plus"] is True
    # El estudiantado no ve las condiciones del contrato.
    student_view = client_for(campus.student).get(f"/api/v1/institutions/{campus.institution.pk}/")
    assert student_view.json()["license"] is None


def test_the_institution_report_is_aggregated(campus) -> None:
    course = make_course(campus)
    services.join_course(campus.student, course.join_code)
    admin = client_for(campus.admin)
    url = f"/api/v1/institutions/{campus.institution.pk}/report.csv"

    response = admin.get(url, HTTP_ACCEPT_LANGUAGE="es")

    assert response.status_code == 200
    assert response["Content-Type"].startswith("text/csv")
    assert "informe-ficticio-universidad-de-ejemplo.csv" in response["Content-Disposition"]
    text = response.content.decode("utf-8-sig")
    assert text.splitlines()[0].startswith("Curso,Estado,Estudiantes")
    assert course.title in text
    assert "alumna.ficticia@example.com" not in text  # sin datos individuales
    assert client_for(campus.teacher).get(url).status_code == 403
    expire_license(campus)
    assert admin.get(url).status_code == 200  # disponible también sin licencia
