"""Estados y transiciones del flujo editorial (sección 17 del documento maestro).

DRAFT → UNDER_REVIEW → VERIFIED → PUBLISHED, con DEPRECATED para retirar contenido.
Las reglas de cada tipo de contenido (validaciones, instantáneas, proyección
publicada) viven en su módulo; aquí solo está lo común. Ver
docs/decisions/0012-flujo-editorial-y-publicacion-por-instantaneas.md.
"""

from typing import Any

from django.conf import settings
from django.contrib.postgres.fields import ArrayField
from django.db import models
from django.utils.translation import gettext_lazy as _

from .models import TimeStampedModel


class EditorialStatus(models.TextChoices):
    DRAFT = "DRAFT", _("Draft")
    UNDER_REVIEW = "UNDER_REVIEW", _("Under review")
    VERIFIED = "VERIFIED", _("Verified")
    PUBLISHED = "PUBLISHED", _("Published")
    DEPRECATED = "DEPRECATED", _("Deprecated")


class AcademicStatus(models.TextChoices):
    """Estado de la revisión académica de la versión publicada (ADR 0032).

    Independiente del flujo editorial: el contenido real se publica con la revisión pendiente
    y lo muestra así; el revisor académico lo aprueba o lo devuelve para corrección.
    """

    NOT_APPLICABLE = "NOT_APPLICABLE", _("Not applicable (fictitious data)")
    PENDING = "PENDING", _("Pending academic review")
    CHANGES_REQUESTED = "CHANGES_REQUESTED", _("Returned for correction")
    APPROVED = "APPROVED", _("Approved by an academic reviewer")


class EditorialAction(models.TextChoices):
    SUBMIT = "submit", _("Submit for review")
    WITHDRAW = "withdraw", _("Return to draft")
    REQUEST_CHANGES = "request_changes", _("Request changes")
    VERIFY = "verify", _("Verify")
    PUBLISH = "publish", _("Publish")
    REVISE = "revise", _("Start a revision")
    DEPRECATE = "deprecate", _("Deprecate")
    REACTIVATE = "reactivate", _("Reactivate")


S = EditorialStatus
A = EditorialAction

# Acción → (estados de origen permitidos, estado de destino).
TRANSITIONS: dict[str, tuple[frozenset[str], str]] = {
    A.SUBMIT: (frozenset({S.DRAFT}), S.UNDER_REVIEW),
    A.WITHDRAW: (frozenset({S.UNDER_REVIEW, S.VERIFIED}), S.DRAFT),
    A.REQUEST_CHANGES: (frozenset({S.UNDER_REVIEW}), S.DRAFT),
    A.VERIFY: (frozenset({S.UNDER_REVIEW}), S.VERIFIED),
    A.PUBLISH: (frozenset({S.VERIFIED}), S.PUBLISHED),
    A.REVISE: (frozenset({S.PUBLISHED}), S.DRAFT),
    A.DEPRECATE: (frozenset({S.DRAFT, S.UNDER_REVIEW, S.VERIFIED, S.PUBLISHED}), S.DEPRECATED),
    A.REACTIVATE: (frozenset({S.DEPRECATED}), S.DRAFT),
}

# Acciones que exigen una nota (motivo visible en la auditoría).
NOTE_REQUIRED = frozenset({A.REQUEST_CHANGES, A.DEPRECATE})


class EditorialModel(TimeStampedModel):
    """Campos comunes de una unidad editorial (estructura o relación).

    ``editorial_status`` es el estado de la copia de trabajo. ``is_live`` indica si
    existe una versión publicada visible para los estudiantes, que puede convivir con
    una revisión en borrador (ver ADR 0012). ``version`` es el número de la última
    versión publicada (0 si nunca se publicó).
    """

    editorial_status = models.CharField(
        _("editorial status"),
        max_length=16,
        choices=EditorialStatus.choices,
        default=EditorialStatus.DRAFT,
        db_index=True,
    )
    version = models.PositiveIntegerField(_("published version"), default=0)
    is_live = models.BooleanField(
        _("visible to students"),
        default=False,
        help_text=_("A published version is currently visible to students."),
    )
    is_fictitious = models.BooleanField(
        _("fictitious data"),
        default=False,
        help_text=_(
            "Development and test data. It can only be published where the settings "
            "allow it, never in production."
        ),
    )
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
        verbose_name=_("created by"),
    )
    submitted_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
        verbose_name=_("submitted by"),
    )
    submitted_at = models.DateTimeField(_("submitted at"), null=True, blank=True)
    verified_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
        verbose_name=_("verified by"),
    )
    verified_at = models.DateTimeField(_("verified at"), null=True, blank=True)
    published_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
        verbose_name=_("published by"),
    )
    published_at = models.DateTimeField(_("published at"), null=True, blank=True)
    deprecated_reason = models.TextField(_("deprecation reason"), blank=True)

    class Meta:
        abstract = True

    @property
    def is_editable(self) -> bool:
        """Solo la copia de trabajo en borrador admite cambios de contenido."""
        return self.editorial_status == EditorialStatus.DRAFT

    @property
    def can_be_deleted(self) -> bool:
        """Solo se borra lo que nunca se publicó; lo publicado se retira."""
        return self.editorial_status == EditorialStatus.DRAFT and self.version == 0


class PublishedReviewState(models.Model):
    """Revisión académica de la versión publicada, en los modelos de lectura (ADR 0032).

    La publicación la pone en «pendiente» (o «no aplicable» si los datos son ficticios); solo
    ``apps.review`` la cambia al registrar una decisión sobre esa misma versión.
    """

    academic_status = models.CharField(
        _("academic review"),
        max_length=20,
        choices=AcademicStatus.choices,
        default=AcademicStatus.PENDING,
        db_index=True,
    )
    academic_reviewed_at = models.DateTimeField(_("academic review date"), null=True, blank=True)
    # Quién envió y verificó esta versión: no pueden hacer su revisión académica.
    prepared_by = ArrayField(
        models.UUIDField(), default=list, blank=True, verbose_name=_("prepared by")
    )

    class Meta:
        abstract = True


def initial_review_state(unit: Any) -> dict[str, Any]:
    """Estado de revisión de una versión recién publicada: cada versión se revisa de nuevo."""
    return {
        "academic_status": (
            AcademicStatus.NOT_APPLICABLE if unit.is_fictitious else AcademicStatus.PENDING
        ),
        "academic_reviewed_at": None,
        "prepared_by": [pk for pk in (unit.submitted_by_id, unit.verified_by_id) if pk],
    }
