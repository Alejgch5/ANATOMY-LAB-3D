"""Catálogo de roles de ANATOMY LAB 3D.

Los roles son códigos estables: los permisos se implementan en el backend
(``apps.accounts.permissions``) y la interfaz traduce cada código.

``VISITOR`` no se almacena: representa a cualquier petición anónima.
En la Fase 8, STUDENT, TEACHER e INSTITUTION_ADMIN también podrán asignarse
dentro de una institución mediante la tabla ``memberships``.
"""

from django.db import models
from django.utils.translation import gettext_lazy as _

VISITOR = "VISITOR"


class RoleCode(models.TextChoices):
    STUDENT = "STUDENT", _("Student")
    TEACHER = "TEACHER", _("Teacher")
    ANATOMY_EDITOR = "ANATOMY_EDITOR", _("Anatomy editor")
    # Revisión académica del contenido (Fase 6, ADR 0025 y 0032): médico anatomista o docente
    # de Anatomía Humana con la titulación registrada en su perfil de revisor.
    ACADEMIC_REVIEWER = "ACADEMIC_REVIEWER", _("Academic reviewer")
    INSTITUTION_ADMIN = "INSTITUTION_ADMIN", _("Institution administrator")
    SYSTEM_ADMIN = "SYSTEM_ADMIN", _("System administrator")


DEFAULT_SIGNUP_ROLE = RoleCode.STUDENT
