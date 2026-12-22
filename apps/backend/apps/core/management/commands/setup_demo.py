"""Carga los datos de la demostración pública (ADR 0055). Solo con ``config.settings.demo``.

    python manage.py setup_demo [--password ...] [--owner-email ... --owner-password ...]

Las contraseñas llegan por defecto de DEMO_PASSWORD, DEMO_OWNER_EMAIL y DEMO_OWNER_PASSWORD (el
.env que genera el instalador): así no aparecen en la línea de órdenes del servidor.

Se puede repetir (también después de una actualización): lo que ya está se salta.

1. El contenido FICTICIO de desarrollo, siempre marcado como tal (lecciones, evaluaciones, casos
   y el modelo geométrico de prueba).
2. La universidad de ejemplo con sus tres cuentas de demostración (estudiante, docente y
   administración), con la contraseña dada.
3. La anatomía real: esqueleto y cuerpo de BodyParts3D, Z-Anatomy, el cuerpo femenino del Human
   Reference Atlas y las relaciones de FMA (las importaciones ya son idempotentes).
4. Las cuentas editoriales ficticias que firman esas publicaciones se quedan sin contraseña: sus
   permisos de edición y de administración no se reparten.
5. La cuenta del responsable (superusuario), si se da su contraseña.
"""

import os
from io import StringIO
from typing import Any

from django.conf import settings
from django.core.management import call_command
from django.core.management.base import BaseCommand, CommandError
from django.utils import timezone

from apps.accounts.models import User
from apps.anatomy.management.commands.seed_fictitious_content import (
    ACCOUNTS as EDITORIAL_ACCOUNTS,
)
from apps.anatomy.models import AnatomicalStructure
from apps.institutions.management.commands.seed_fictitious_institution import (
    ACCOUNTS as DEMO_ACCOUNTS,
)
from apps.institutions.models import Institution

# En el orden que exigen: Z-Anatomy completa el cuerpo de BodyParts3D, el HRA va después y las
# relaciones de FMA se publican al final, entre todas las estructuras.
IMPORTS = (
    "import_bodyparts3d_skeleton",
    "import_bodyparts3d_body",
    "import_z_anatomy",
    "import_hra",
    "import_fma_relations",
)


class Command(BaseCommand):
    help = "Carga (o completa) los datos de la demostración pública. Solo en la demostración."

    def add_arguments(self, parser) -> None:
        parser.add_argument(
            "--password",
            default=os.environ.get("DEMO_PASSWORD", ""),
            help="Contraseña de las cuentas de demostración (por defecto, DEMO_PASSWORD).",
        )
        parser.add_argument(
            "--owner-email",
            default=os.environ.get("DEMO_OWNER_EMAIL", "responsable.demo@example.com"),
        )
        parser.add_argument(
            "--owner-password",
            default=os.environ.get("DEMO_OWNER_PASSWORD", ""),
            help="Sin ella no se crea la cuenta del responsable (DEMO_OWNER_PASSWORD).",
        )

    def handle(self, *args: Any, **options: Any) -> None:
        if not getattr(settings, "DEMO_MODE", False):
            raise CommandError(
                "setup_demo solo funciona con config.settings.demo: carga datos FICTICIOS y "
                "cuentas de demostración que nunca deben llegar a producción."
            )
        password = options["password"]
        if not password:
            raise CommandError(
                "Falta la contraseña de las cuentas de demostración (DEMO_PASSWORD)."
            )
        editor, verifier, approver = (email for email, _name, _role in EDITORIAL_ACCOUNTS)

        if AnatomicalStructure.objects.filter(is_fictitious=True).exists():
            self.stdout.write("Contenido ficticio: ya estaba.")
        else:
            # Su salida lleva las contraseñas de las cuentas editoriales: no se muestra.
            call_command("seed_fictitious_content", stdout=StringIO())
            self.stdout.write("Contenido ficticio: cargado.")

        if Institution.objects.filter(is_fictitious=True).exists():
            for email, _name, _role in DEMO_ACCOUNTS:
                user = User.objects.get(email=email)
                user.set_password(password)
                user.save(update_fields=["password"])
            self.stdout.write("Universidad de ejemplo: ya estaba (contraseñas actualizadas).")
        else:
            call_command("seed_fictitious_institution", password=password, stdout=StringIO())
            self.stdout.write("Universidad de ejemplo: creada.")

        for name in IMPORTS:
            self.stdout.write(f"{name}…")
            call_command(
                name, editor=editor, verifier=verifier, approver=approver, stdout=self.stdout
            )

        for email, _name, _role in EDITORIAL_ACCOUNTS:
            user = User.objects.get(email=email)
            user.set_unusable_password()
            user.save(update_fields=["password"])

        if options["owner_password"]:
            self._owner(options["owner_email"], options["owner_password"])

        accounts = ", ".join(email for email, _name, _role in DEMO_ACCOUNTS)
        self.stdout.write(self.style.SUCCESS(f"Demostración lista. Cuentas: {accounts}."))

    def _owner(self, email: str, password: str) -> None:
        owner = User.objects.filter(email=email).first()
        if owner is None:
            User.objects.create_superuser(
                email=email,
                password=password,
                first_name="Responsable",
                last_name="Demostración",
                email_verified_at=timezone.now(),
            )
            self.stdout.write(f"Cuenta del responsable: {email} (creada).")
        else:
            owner.set_password(password)
            owner.save(update_fields=["password"])
            self.stdout.write(f"Cuenta del responsable: {email} (contraseña actualizada).")
