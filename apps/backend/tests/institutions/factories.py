"""Mundo FICTICIO de la plataforma universitaria para las pruebas.

Personas con correos del dominio reservado example.com (RFC 2606); ninguna es real.
"""

from dataclasses import dataclass
from datetime import timedelta

from django.utils import timezone
from rest_framework.test import APIClient

from apps.accounts.models import User
from apps.accounts.services import register_user
from apps.institutions import courses as course_services
from apps.institutions.choices import CourseStatus, InstitutionRole
from apps.institutions.membership import grant_role
from apps.institutions.models import Course, CourseModule, Institution
from apps.subscriptions.models import InstitutionLicense
from tests.conftest import TEST_PASSWORD, login


def make_user(email: str, *, verified: bool = True, first_name: str = "Persona") -> User:
    user = register_user(
        email=email, password=TEST_PASSWORD, first_name=first_name, last_name="Ficticia"
    )
    if verified:
        user.email_verified_at = timezone.now()
        user.save(update_fields=["email_verified_at"])
    return user


def client_for(user: User) -> APIClient:
    access = login(APIClient(headers={"X-Requested-With": "XMLHttpRequest"}), user.email).json()[
        "access"
    ]
    client = APIClient()
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")
    return client


@dataclass
class Campus:
    institution: Institution
    admin: User
    teacher: User
    student: User
    outsider: User


def make_license(institution: Institution, **fields) -> InstitutionLicense:
    """Licencia Institution vigente (ADR 0050); ``fields`` cambia sus condiciones."""
    fields.setdefault("starts_on", timezone.localdate() - timedelta(days=30))
    return InstitutionLicense.objects.create(institution=institution, **fields)


def make_campus(
    *, fictitious: bool = True, domains: list[str] | None = None, licensed: bool = True
) -> Campus:
    institution = Institution.objects.create(
        name="[FICTICIO] Universidad de Ejemplo",
        country="ES",
        email_domains=domains or [],
        is_fictitious=fictitious,
    )
    if licensed:
        make_license(institution)
    admin = make_user("admin.ficticia@example.com", first_name="Adela")
    teacher = make_user("docente.ficticio@example.com", first_name="Diego")
    student = make_user("alumna.ficticia@example.com", first_name="Alba")
    outsider = make_user("externo.ficticio@example.com", first_name="Ernesto")
    grant_role(institution, admin, InstitutionRole.INSTITUTION_ADMIN)
    grant_role(institution, teacher, InstitutionRole.TEACHER)
    return Campus(institution, admin, teacher, student, outsider)


def make_course(campus: Campus, *, status: str = CourseStatus.ACTIVE, **fields) -> Course:
    data = {"title": "[FICTICIO] Anatomía I", "status": status, **fields}
    return course_services.create_course(campus.teacher, campus.institution, data)


def make_module(course: Course, teacher: User, title: str = "[FICTICIO] Bloque 1") -> CourseModule:
    return course_services.create_module(teacher, course, {"title": title})
