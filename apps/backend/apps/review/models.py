"""Revisión académica (ADR 0025 y 0032).

- ``ReviewerProfile`` (academic_reviewer_profiles): titulación y centro del revisor, que el
  ADR 0025 exige registrar.
- ``AcademicReview`` (academic_reviews): historial inmutable. Cada fila es la revisión de una
  versión publicada concreta de una unidad editorial: quién, cuándo, qué aspectos, la decisión,
  las observaciones y las correcciones propuestas. Una versión nueva vuelve a quedar pendiente.
"""

import uuid

from django.conf import settings
from django.contrib.postgres.fields import ArrayField
from django.db import models
from django.db.models import Q
from django.utils.translation import gettext_lazy as _

from apps.anatomy.choices import VersionedEntityType
from apps.core.models import TimeStampedModel

from .choices import ReviewAspect, ReviewDecision


class ReviewerProfile(TimeStampedModel):
    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="reviewer_profile",
        verbose_name=_("user"),
    )
    qualification = models.CharField(_("qualification"), max_length=255)
    institution = models.CharField(_("institution"), max_length=255, blank=True)
    specialty = models.CharField(_("specialty"), max_length=255, blank=True)
    active_since = models.DateField(_("reviewer since"))
    notes = models.TextField(_("notes"), blank=True)

    class Meta:
        db_table = "academic_reviewer_profiles"
        verbose_name = _("academic reviewer profile")
        verbose_name_plural = _("academic reviewer profiles")

    def __str__(self) -> str:
        return f"{self.user} ({self.qualification})"


class AcademicReview(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    entity_type = models.CharField(
        _("content type"), max_length=20, choices=VersionedEntityType.choices
    )
    entity_id = models.UUIDField(_("content id"))
    version = models.PositiveIntegerField(_("reviewed version"))
    entity_repr = models.CharField(_("content"), max_length=255)
    reviewer = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="academic_reviews",
        verbose_name=_("reviewer"),
    )
    decision = models.CharField(_("decision"), max_length=20, choices=ReviewDecision.choices)
    aspects = ArrayField(
        models.CharField(max_length=20, choices=ReviewAspect.choices),
        default=list,
        blank=True,
        verbose_name=_("aspects reviewed"),
    )
    observations = models.TextField(_("observations"), blank=True)
    corrections = models.TextField(_("proposed corrections"), blank=True)
    created_at = models.DateTimeField(_("reviewed at"), auto_now_add=True)

    class Meta:
        db_table = "academic_reviews"
        verbose_name = _("academic review")
        verbose_name_plural = _("academic reviews")
        ordering = ["-created_at"]
        indexes = [
            models.Index(
                fields=["entity_type", "entity_id", "-created_at"],
                name="academic_reviews_entity_idx",
            )
        ]
        constraints = [
            # Devolver para corrección o dejar una observación exige escribirla.
            models.CheckConstraint(
                condition=Q(decision=ReviewDecision.APPROVED) | ~Q(observations=""),
                name="academic_reviews_observations_required",
            )
        ]

    def __str__(self) -> str:
        return f"{self.entity_repr} v{self.version} · {self.get_decision_display()}"

    @property
    def aspect_labels(self) -> list[str]:
        return [str(ReviewAspect(code).label) for code in self.aspects]
