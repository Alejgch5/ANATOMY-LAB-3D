"""Enumeraciones de la plataforma universitaria (ADR 0045 y 0046)."""

from django.db import models
from django.utils.translation import gettext_lazy as _

from apps.accounts.roles import RoleCode


class InstitutionRole(models.TextChoices):
    """Roles dentro de una institución (tabla memberships; ADR 0005 y 0045)."""

    STUDENT = RoleCode.STUDENT.value, _("Student")
    TEACHER = RoleCode.TEACHER.value, _("Teacher")
    INSTITUTION_ADMIN = RoleCode.INSTITUTION_ADMIN.value, _("Institution administrator")


class CourseStatus(models.TextChoices):
    # Solo lo ven sus docentes.
    DRAFT = "DRAFT", _("Draft")
    # Lo ven sus estudiantes.
    ACTIVE = "ACTIVE", _("Active")
    # Solo lectura.
    ARCHIVED = "ARCHIVED", _("Archived")


class CourseRole(models.TextChoices):
    TEACHER = "TEACHER", _("Teacher")
    STUDENT = "STUDENT", _("Student")


class CourseItemKind(models.TextChoices):
    # Lección, recorrido, disección guiada o caso clínico publicados.
    ACTIVITY = "ACTIVITY", _("Learning activity")
    # Evaluación del laboratorio con alcance de curso (ADR 0046).
    ASSESSMENT = "ASSESSMENT", _("Course assessment")


class ResultsVisibility(models.TextChoices):
    # En práctica, tras cada respuesta; en examen, al terminar.
    IMMEDIATE = "IMMEDIATE", _("As the mode allows")
    # Al llegar la fecha límite del elemento (solo exámenes).
    AFTER_CLOSE = "AFTER_CLOSE", _("When the window closes")


class InvitationStatus(models.TextChoices):
    PENDING = "PENDING", _("Pending")
    ACCEPTED = "ACCEPTED", _("Accepted")
    DECLINED = "DECLINED", _("Declined")
    REVOKED = "REVOKED", _("Revoked")
    EXPIRED = "EXPIRED", _("Expired")
