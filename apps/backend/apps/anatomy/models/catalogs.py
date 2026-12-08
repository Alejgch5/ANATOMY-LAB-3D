"""Catálogos de navegación: sistemas, regiones, disciplinas y tipos de relación.

Se identifican por un código estable (clave primaria). Las filas iniciales proceden
del documento maestro (secciones 6.1-6.3 y 7.3) y se crean en la migración
0002_seed_catalogs. Los nombres latinos quedan vacíos hasta confirmar la licencia de
la terminología y su revisión (docs/LICENSING.md).
"""

from django.core.exceptions import ValidationError
from django.db import models
from django.utils.translation import gettext_lazy as _

from apps.core.models import TimeStampedModel

from ..choices import RelationshipCategory


class CatalogEntry(TimeStampedModel):
    code = models.SlugField(_("code"), max_length=64, primary_key=True)
    name_es = models.CharField(_("name (Spanish)"), max_length=150)
    name_en = models.CharField(_("name (English)"), max_length=150)
    name_la = models.CharField(_("name (Latin)"), max_length=150, blank=True)
    description_es = models.TextField(_("description (Spanish)"), blank=True)
    description_en = models.TextField(_("description (English)"), blank=True)
    display_order = models.PositiveSmallIntegerField(_("display order"), default=0)
    is_active = models.BooleanField(_("active"), default=True)

    class Meta:
        abstract = True
        ordering = ["display_order", "name_es"]

    def __str__(self) -> str:
        return self.name_es


class AnatomicalSystem(CatalogEntry):
    class Meta(CatalogEntry.Meta):
        db_table = "anatomical_systems"
        verbose_name = _("anatomical system")
        verbose_name_plural = _("anatomical systems")


class AnatomicalRegion(CatalogEntry):
    parent = models.ForeignKey(
        "self",
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="children",
        verbose_name=_("parent region"),
    )

    class Meta(CatalogEntry.Meta):
        db_table = "anatomical_regions"
        verbose_name = _("anatomical region")
        verbose_name_plural = _("anatomical regions")
        constraints = [
            models.CheckConstraint(
                condition=~models.Q(parent=models.F("code")),
                name="anatomical_regions_not_own_parent",
            ),
        ]

    def clean(self) -> None:
        super().clean()
        ancestor = self.parent
        while ancestor is not None:
            if ancestor.pk == self.pk:
                raise ValidationError({"parent": _("A region cannot be inside itself.")})
            ancestor = ancestor.parent


class AnatomicalDiscipline(CatalogEntry):
    class Meta(CatalogEntry.Meta):
        db_table = "anatomical_disciplines"
        verbose_name = _("anatomical discipline")
        verbose_name_plural = _("anatomical disciplines")


class RelationshipType(TimeStampedModel):
    """Tipo de relación que se guarda en un único sentido, con su etiqueta inversa."""

    code = models.CharField(_("code"), max_length=40, primary_key=True)
    inverse_code = models.CharField(_("inverse code"), max_length=40, unique=True)
    category = models.CharField(_("category"), max_length=16, choices=RelationshipCategory.choices)
    is_symmetric = models.BooleanField(_("symmetric"), default=False)
    label_es = models.CharField(_("label (Spanish)"), max_length=100)
    label_en = models.CharField(_("label (English)"), max_length=100)
    inverse_label_es = models.CharField(_("inverse label (Spanish)"), max_length=100)
    inverse_label_en = models.CharField(_("inverse label (English)"), max_length=100)
    description_es = models.TextField(_("description (Spanish)"), blank=True)
    description_en = models.TextField(_("description (English)"), blank=True)
    display_order = models.PositiveSmallIntegerField(_("display order"), default=0)

    class Meta:
        db_table = "relationship_types"
        ordering = ["display_order", "code"]
        verbose_name = _("relationship type")
        verbose_name_plural = _("relationship types")
        constraints = [
            models.CheckConstraint(
                condition=(
                    models.Q(is_symmetric=True, inverse_code=models.F("code"))
                    | models.Q(is_symmetric=False) & ~models.Q(inverse_code=models.F("code"))
                ),
                name="relationship_types_inverse_consistent",
            ),
        ]

    def __str__(self) -> str:
        return self.label_es
