"""Institución FICTICIA de desarrollo con un curso de ejemplo (ADR 0045 y 0046).

Necesita antes el contenido FICTICIO (``seed_fictitious_content``). Nunca se ejecuta en
producción: exige ANATOMY_ALLOW_FICTITIOUS_CONTENT, como el resto de datos ficticios.

Crea:
- «[FICTICIO] Universidad de Ejemplo» con su administración, un docente y un estudiante (correos
  de example.com, que el comando da por verificados);
- una licencia Institution vigente (sin límite de plazas y con Plus para sus miembros);
- el curso activo «[FICTICIO] Anatomía del miembro superior» con el código ANATEJEM, dos grupos,
  dos módulos con actividades FICTICIAS y una evaluación del curso.

Las contraseñas son aleatorias y se muestran al crearlas; las pruebas E2E fijan una con
``--password``.
"""

import secrets
from datetime import timedelta
from typing import Any

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils import timezone

from apps.accounts.models import User
from apps.learning.models import PublishedLearningItem
from apps.subscriptions.models import InstitutionLicense

from ... import courses
from ...choices import CourseStatus, InstitutionRole
from ...membership import grant_role
from ...models import Enrollment, Institution

INSTITUTION = "[FICTICIO] Universidad de Ejemplo"
COURSE = "[FICTICIO] Anatomía del miembro superior"
JOIN_CODE = "ANATEJEM"
ACCOUNTS = (
    ("admin.universidad@example.com", "Adela", InstitutionRole.INSTITUTION_ADMIN),
    ("docente.universidad@example.com", "Diego", InstitutionRole.TEACHER),
    ("estudiante.universidad@example.com", "Alba", InstitutionRole.STUDENT),
)
REQUIRED_ACTIVITIES = (
    "ficticio-leccion-brazo",
    "ficticio-recorrido-nervio",
    "ficticio-diseccion-brazo",
)


class Command(BaseCommand):
    help = "Crea una institución FICTICIA con un curso de ejemplo (solo desarrollo y pruebas)."

    def add_arguments(self, parser) -> None:
        parser.add_argument(
            "--reset", action="store_true", help="Borra antes las instituciones ficticias."
        )
        parser.add_argument(
            "--password",
            default="",
            help="Contraseña de las cuentas ficticias (por defecto, una aleatoria por cuenta).",
        )

    def handle(self, *args: Any, **options: Any) -> None:
        if not settings.ANATOMY_ALLOW_FICTITIOUS_CONTENT:
            raise CommandError(
                "ANATOMY_ALLOW_FICTITIOUS_CONTENT está desactivado: este entorno no admite "
                "datos ficticios."
            )
        if options["reset"]:
            Institution.objects.filter(is_fictitious=True).delete()
        elif Institution.objects.filter(is_fictitious=True).exists():
            raise CommandError("Ya existe una institución ficticia. Usa --reset para recrearla.")
        published = set(
            PublishedLearningItem.objects.filter(
                slug__in=REQUIRED_ACTIVITIES, is_fictitious=True
            ).values_list("slug", flat=True)
        )
        if missing := sorted(set(REQUIRED_ACTIVITIES) - published):
            raise CommandError(
                f"Faltan actividades ficticias ({', '.join(missing)}): ejecuta antes "
                "seed_fictitious_content."
            )
        with transaction.atomic():
            users = self._accounts(options["password"])
            self._institution(users)
        self.stdout.write(self.style.SUCCESS("Institución ficticia creada."))

    def _accounts(self, password: str) -> dict[str, User]:
        users = {}
        for email, first_name, role in ACCOUNTS:
            user = User.objects.filter(email=email).first()
            chosen = password or secrets.token_urlsafe(12)
            if user is None:
                user = User.objects.create_user(
                    email=email,
                    password=chosen,
                    first_name=first_name,
                    last_name="Ficticia",
                    email_verified_at=timezone.now(),
                )
                if not password:
                    self.stdout.write(f"Cuenta de desarrollo: {email} · contraseña: {chosen}")
            elif password:
                user.set_password(password)
                user.save(update_fields=["password"])
            users[role] = user
        return users

    def _institution(self, users: dict[str, User]) -> None:
        institution = Institution.objects.create(
            name=INSTITUTION, country="ES", website="https://example.com", is_fictitious=True
        )
        # Licencia Institution vigente, sin límite de plazas y con Plus para sus miembros
        # (ADR 0050).
        InstitutionLicense.objects.create(
            institution=institution,
            starts_on=timezone.localdate(),
            reference="[FICTICIO] Contrato de desarrollo",
        )
        teacher = users[InstitutionRole.TEACHER]
        student = users[InstitutionRole.STUDENT]
        for role, user in users.items():
            grant_role(institution, user, role)
        course = courses.create_course(
            teacher,
            institution,
            {
                "title": COURSE,
                "code": "ANAT-101",
                "term": "2026-2027",
                "description": "[FICTICIO] Curso de ejemplo con contenido FICTICIO de desarrollo.",
                "status": CourseStatus.ACTIVE,
            },
        )
        course.join_code = JOIN_CODE
        course.save(update_fields=["join_code"])
        group_a = courses.create_group(teacher, course, "Grupo A")
        courses.create_group(teacher, course, "Grupo B")
        now = timezone.now()
        first = courses.create_module(teacher, course, {"title": "[FICTICIO] Bloque 1: el brazo"})
        courses.add_activity_item(
            teacher,
            first,
            "LESSON",
            "ficticio-leccion-brazo",
            {
                "notes": "[FICTICIO] Leed la lección antes de la práctica.",
                "due_at": now + timedelta(days=7),
            },
        )
        courses.add_activity_item(teacher, first, "TOUR", "ficticio-recorrido-nervio", {})
        courses.add_assessment_item(
            teacher,
            first,
            {
                "title": "[FICTICIO] Control del brazo",
                "description": "[FICTICIO] Preguntas de sistema y región (datos ficticios).",
                "kinds": ["SYSTEM", "REGION"],
                "question_count": 4,
                "mode": "EXAM",
                "passing_percent": 50,
            },
            {"max_attempts": 2, "due_at": now + timedelta(days=14)},
        )
        second = courses.create_module(teacher, course, {"title": "[FICTICIO] Bloque 2: disección"})
        courses.add_activity_item(teacher, second, "DISSECTION", "ficticio-diseccion-brazo", {})
        Enrollment.objects.create(course=course, user=student, role="STUDENT", group=group_a)
