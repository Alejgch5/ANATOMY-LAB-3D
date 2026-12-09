"""Citas: qué fuente respalda cada dato (tabla citations, entidad AnatomicalCitation).

Una cita pertenece siempre a una unidad editorial (una estructura o una relación) y
puede concretar el elemento que respalda: un accidente o una variante de esa
estructura, y el dato concreto (``scope``).
"""

from django.core.exceptions import ValidationError
from django.db import models
from django.utils.translation import gettext_lazy as _

from apps.core.models import TimeStampedModel

from .parts import AnatomicalLandmark, AnatomicalVariant
from .relationships import StructureRelationship
from .structures import AnatomicalStructure


class AnatomicalCitation(TimeStampedModel):
    source = models.ForeignKey(
        "references.BibliographicSource",
        on_delete=models.PROTECT,
        related_name="citations",
        verbose_name=_("source"),
    )
    structure = models.ForeignKey(
        AnatomicalStructure,
        null=True,
        blank=True,
        on_delete=models.CASCADE,
        related_name="citations",
        verbose_name=_("structure"),
    )
    relationship = models.ForeignKey(
        StructureRelationship,
        null=True,
        blank=True,
        on_delete=models.CASCADE,
        related_name="citations",
        verbose_name=_("relationship"),
    )
    landmark = models.ForeignKey(
        AnatomicalLandmark,
        null=True,
        blank=True,
        on_delete=models.CASCADE,
        related_name="citations",
        verbose_name=_("landmark"),
    )
    variant = models.ForeignKey(
        AnatomicalVariant,
        null=True,
        blank=True,
        on_delete=models.CASCADE,
        related_name="citations",
        verbose_name=_("variant"),
    )
    scope = models.CharField(
        _("supported data"),
        max_length=120,
        blank=True,
        help_text=_("What this citation supports, e.g. “action” or “course”."),
    )
    locator = models.CharField(
        _("location in the source"),
        max_length=120,
        blank=True,
        help_text=_("Page, figure, table or section."),
    )
    note = models.TextField(_("note"), blank=True)

    class Meta:
        db_table = "citations"
        ordering = ["created_at"]
        verbose_name = _("citation")
        verbose_name_plural = _("citations")
        constraints = [
            models.CheckConstraint(
                condition=(
                    models.Q(structure__isnull=False, relationship__isnull=True)
                    | models.Q(structure__isnull=True, relationship__isnull=False)
                ),
                name="citations_one_unit",
            ),
            models.CheckConstraint(
                condition=models.Q(landmark__isnull=True, variant__isnull=True)
                | models.Q(structure__isnull=False),
                name="citations_parts_need_structure",
            ),
            models.CheckConstraint(
                condition=models.Q(landmark__isnull=True) | models.Q(variant__isnull=True),
                name="citations_one_part",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.source} {self.locator}".strip()

    def clean(self) -> None:
        super().clean()
        errors = {}
        if self.landmark_id and self.landmark.structure_id != self.structure_id:
            errors["landmark"] = _("The landmark must belong to the cited structure.")
        if self.variant_id and self.variant.structure_id != self.structure_id:
            errors["variant"] = _("The variant must belong to the cited structure.")
        if self.landmark_id and self.variant_id:
            errors["variant"] = _("A citation supports a landmark or a variant, not both.")
        if errors:
            raise ValidationError(errors)
