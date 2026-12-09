"""Accidentes y variantes: forman parte de la unidad editorial de su estructura."""

import uuid

from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models
from django.db.models.functions import Lower
from django.utils.translation import gettext_lazy as _

from apps.core.models import TimeStampedModel

from ..choices import LandmarkType
from .structures import AnatomicalStructure


class AnatomicalLandmark(TimeStampedModel):
    """Accidente o referencia de una estructura (óseo, articular o de superficie)."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    structure = models.ForeignKey(
        AnatomicalStructure,
        on_delete=models.CASCADE,
        related_name="landmarks",
        verbose_name=_("structure"),
    )
    landmark_type = models.CharField(_("type"), max_length=20, choices=LandmarkType.choices)
    name_es = models.CharField(_("name (Spanish)"), max_length=255)
    name_en = models.CharField(_("name (English)"), max_length=255, blank=True)
    name_la = models.CharField(_("name (Latin)"), max_length=255, blank=True)
    description_es = models.TextField(_("description (Spanish)"), blank=True)
    description_en = models.TextField(_("description (English)"), blank=True)
    is_palpable = models.BooleanField(
        _("palpable"), null=True, blank=True, help_text=_("Relevant for surface anatomy.")
    )
    display_order = models.PositiveSmallIntegerField(_("display order"), default=0)

    class Meta:
        db_table = "anatomical_landmarks"
        ordering = ["structure", "display_order", "name_es"]
        verbose_name = _("anatomical landmark")
        verbose_name_plural = _("anatomical landmarks")
        constraints = [
            models.UniqueConstraint(
                "structure", Lower("name_es"), name="anatomical_landmarks_unique_name"
            ),
        ]

    def __str__(self) -> str:
        return f"{self.name_es} ({self.structure.code})"


class AnatomicalVariant(TimeStampedModel):
    """Variación anatómica documentada de una estructura."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    structure = models.ForeignKey(
        AnatomicalStructure,
        on_delete=models.CASCADE,
        related_name="variants",
        verbose_name=_("structure"),
    )
    title_es = models.CharField(_("title (Spanish)"), max_length=255)
    title_en = models.CharField(_("title (English)"), max_length=255, blank=True)
    description_es = models.TextField(_("description (Spanish)"))
    description_en = models.TextField(_("description (English)"), blank=True)
    prevalence_percent = models.DecimalField(
        _("prevalence (%)"),
        max_digits=5,
        decimal_places=2,
        null=True,
        blank=True,
        validators=[MinValueValidator(0), MaxValueValidator(100)],
        help_text=_("Only with a citation that supports it."),
    )
    clinical_significance_es = models.TextField(_("clinical significance (Spanish)"), blank=True)
    clinical_significance_en = models.TextField(_("clinical significance (English)"), blank=True)
    display_order = models.PositiveSmallIntegerField(_("display order"), default=0)

    class Meta:
        db_table = "anatomical_variants"
        ordering = ["structure", "display_order", "title_es"]
        verbose_name = _("anatomical variant")
        verbose_name_plural = _("anatomical variants")
        constraints = [
            models.CheckConstraint(
                condition=models.Q(prevalence_percent__isnull=True)
                | models.Q(prevalence_percent__gte=0, prevalence_percent__lte=100),
                name="anatomical_variants_prevalence_range",
            ),
        ]

    def __str__(self) -> str:
        return self.title_es
