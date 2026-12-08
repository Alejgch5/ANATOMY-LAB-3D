"""Relaciones tipadas entre estructuras (structure_relationships).

Cada relación es una unidad editorial propia. Se guarda en un único sentido
(canónico) y la API ofrece también la vista inversa. Las simétricas se normalizan
con el origen de menor UUID para que no puedan duplicarse en ambos sentidos
(ADR 0014).
"""

import uuid

from django.core.exceptions import ValidationError
from django.db import models
from django.utils.translation import gettext_lazy as _

from apps.core.editorial import EditorialModel

from ..choices import RelationshipModality
from ..rules import ALLOWED_MODALITIES, SYMMETRIC_RELATIONSHIP_TYPES, relationship_errors
from .catalogs import AnatomicalRegion, RelationshipType
from .parts import AnatomicalLandmark
from .structures import AnatomicalStructure


def _modality_condition() -> models.Q:
    condition = models.Q(modality="")
    for type_code, modalities in ALLOWED_MODALITIES.items():
        condition |= models.Q(relationship_type=type_code, modality__in=sorted(modalities))
    return condition


class StructureRelationship(EditorialModel):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    source = models.ForeignKey(
        AnatomicalStructure,
        on_delete=models.PROTECT,
        related_name="outgoing_relationships",
        verbose_name=_("source structure"),
    )
    relationship_type = models.ForeignKey(
        RelationshipType,
        on_delete=models.PROTECT,
        related_name="relationships",
        verbose_name=_("relationship type"),
    )
    target = models.ForeignKey(
        AnatomicalStructure,
        on_delete=models.PROTECT,
        related_name="incoming_relationships",
        verbose_name=_("target structure"),
    )
    modality = models.CharField(
        _("qualifier"), max_length=16, choices=RelationshipModality.choices, blank=True
    )
    source_landmark = models.ForeignKey(
        AnatomicalLandmark,
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="+",
        verbose_name=_("landmark of the source"),
    )
    target_landmark = models.ForeignKey(
        AnatomicalLandmark,
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="+",
        verbose_name=_("landmark of the target"),
    )
    context_region = models.ForeignKey(
        AnatomicalRegion,
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="+",
        verbose_name=_("context region"),
    )
    context_note_es = models.CharField(_("context (Spanish)"), max_length=255, blank=True)
    context_note_en = models.CharField(_("context (English)"), max_length=255, blank=True)
    description_es = models.TextField(_("description (Spanish)"), blank=True)
    description_en = models.TextField(_("description (English)"), blank=True)

    class Meta:
        db_table = "structure_relationships"
        ordering = ["created_at"]
        verbose_name = _("anatomical relationship")
        verbose_name_plural = _("anatomical relationships")
        indexes = [
            models.Index(fields=["source", "relationship_type"], name="relationships_source_idx"),
            models.Index(fields=["target", "relationship_type"], name="relationships_target_idx"),
        ]
        constraints = [
            models.CheckConstraint(
                condition=~models.Q(source=models.F("target")),
                name="structure_relationships_not_self",
            ),
            models.CheckConstraint(
                condition=_modality_condition(),
                name="structure_relationships_modality_by_type",
            ),
            models.CheckConstraint(
                condition=~models.Q(relationship_type__in=sorted(SYMMETRIC_RELATIONSHIP_TYPES))
                | models.Q(source__lt=models.F("target")),
                name="structure_relationships_symmetric_order",
            ),
            models.UniqueConstraint(
                fields=[
                    "source",
                    "relationship_type",
                    "target",
                    "modality",
                    "source_landmark",
                    "target_landmark",
                    "context_region",
                ],
                nulls_distinct=False,
                name="structure_relationships_unique",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.source.code} {self.relationship_type_id} {self.target.code}"

    @property
    def is_symmetric(self) -> bool:
        return self.relationship_type_id in SYMMETRIC_RELATIONSHIP_TYPES

    def normalize(self) -> None:
        """Ordena origen y destino de las relaciones simétricas."""
        if (
            self.is_symmetric
            and self.source_id
            and self.target_id
            and self.source_id > self.target_id
        ):
            self.source, self.target = self.target, self.source
            self.source_landmark, self.target_landmark = self.target_landmark, self.source_landmark

    def clean(self) -> None:
        # Antes de validar las restricciones: el formulario puede traer el orden inverso.
        self.normalize()
        super().clean()
        errors: dict[str, str] = {}
        if self.source_id and self.target_id and self.source_id == self.target_id:
            errors["target"] = _("A structure cannot be related to itself.")
        if self.source_landmark_id and self.source_landmark.structure_id != self.source_id:
            errors["source_landmark"] = _("The landmark must belong to the source structure.")
        if self.target_landmark_id and self.target_landmark.structure_id != self.target_id:
            errors["target_landmark"] = _("The landmark must belong to the target structure.")
        if self.relationship_type_id and self.source_id and self.target_id:
            errors.update(
                relationship_errors(
                    self.relationship_type_id,
                    self.source.structure_type,
                    self.target.structure_type,
                    self.modality,
                )
            )
        if errors:
            raise ValidationError(errors)

    def save(self, *args, **kwargs) -> None:
        self.normalize()
        super().save(*args, **kwargs)
