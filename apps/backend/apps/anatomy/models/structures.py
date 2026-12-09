"""Estructura anatómica (entidad central), sus nombres, pertenencias y jerarquía."""

import uuid

from django.core.exceptions import ValidationError
from django.db import connection, models
from django.db.models import OuterRef, Subquery
from django.db.models.functions import Lower
from django.utils.translation import gettext_lazy as _

from apps.core.editorial import EditorialModel
from apps.core.models import TimeStampedModel

from ..choices import (
    AnatomicalLayer,
    ExternalIdSystem,
    HierarchyType,
    NameLanguage,
    NameType,
    PrecisionLevel,
    StructureType,
)
from ..rules import DEFAULT_LAYER_BY_TYPE
from .catalogs import AnatomicalRegion, AnatomicalSystem

CODE_SEQUENCE = "anatomical_structure_code_seq"


def next_structure_code() -> str:
    """Código único legible (AL-000001), de una secuencia de PostgreSQL sin colisiones."""
    with connection.cursor() as cursor:
        cursor.execute("SELECT nextval(%s)", [CODE_SEQUENCE])
        (value,) = cursor.fetchone()
    return f"AL-{value:06d}"


class StructureQuerySet(models.QuerySet):
    def with_preferred_names(self) -> "StructureQuerySet":
        def preferred(language: str) -> Subquery:
            return Subquery(
                StructureName.objects.filter(
                    structure=OuterRef("pk"), language=language, name_type=NameType.PREFERRED
                ).values("text")[:1]
            )

        return self.annotate(
            preferred_name_es=preferred(NameLanguage.ES),
            preferred_name_en=preferred(NameLanguage.EN),
        )


class AnatomicalStructure(EditorialModel):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    code = models.CharField(_("code"), max_length=16, unique=True, editable=False)
    structure_type = models.CharField(_("type"), max_length=20, choices=StructureType.choices)
    layer = models.CharField(
        _("3D layer"), max_length=24, choices=AnatomicalLayer.choices, blank=True
    )
    precision_level = models.PositiveSmallIntegerField(
        _("precision level"), choices=PrecisionLevel.choices, default=PrecisionLevel.MAIN
    )
    description_es = models.TextField(_("description (Spanish)"), blank=True)
    description_en = models.TextField(_("description (English)"), blank=True)
    function_es = models.TextField(_("function (Spanish)"), blank=True)
    function_en = models.TextField(_("function (English)"), blank=True)
    clinical_notes_es = models.TextField(_("clinical application (Spanish)"), blank=True)
    clinical_notes_en = models.TextField(_("clinical application (English)"), blank=True)
    systems = models.ManyToManyField(
        AnatomicalSystem,
        through="StructureSystem",
        related_name="structures",
        blank=True,
        verbose_name=_("systems"),
    )
    regions = models.ManyToManyField(
        AnatomicalRegion,
        through="StructureRegion",
        related_name="structures",
        blank=True,
        verbose_name=_("regions"),
    )

    objects = StructureQuerySet.as_manager()

    class Meta:
        db_table = "anatomical_structures"
        ordering = ["code"]
        verbose_name = _("anatomical structure")
        verbose_name_plural = _("anatomical structures")
        indexes = [models.Index(fields=["structure_type"], name="anatomical_structures_type_idx")]

    def __str__(self) -> str:
        name = self.preferred_name(NameLanguage.ES) or _("(unnamed)")
        return f"{self.code} · {name}" if self.code else str(name)

    def preferred_name(self, language: str) -> str:
        annotated = getattr(self, f"preferred_name_{language}", None)
        if annotated is not None:
            return annotated
        if self._state.adding:
            return ""
        name = self.names.filter(language=language, name_type=NameType.PREFERRED).first()
        return name.text if name else ""

    def save(self, *args, **kwargs) -> None:
        if not self.code:
            self.code = next_structure_code()
        if self._state.adding and not self.layer:
            self.layer = DEFAULT_LAYER_BY_TYPE.get(self.structure_type, "")
        super().save(*args, **kwargs)


class StructureSystem(models.Model):
    structure = models.ForeignKey(
        AnatomicalStructure, on_delete=models.CASCADE, related_name="system_links"
    )
    system = models.ForeignKey(
        AnatomicalSystem, on_delete=models.PROTECT, related_name="+", verbose_name=_("system")
    )
    is_primary = models.BooleanField(_("primary"), default=False)

    class Meta:
        db_table = "structure_systems"
        ordering = ["-is_primary", "system__display_order"]
        verbose_name = _("system membership")
        verbose_name_plural = _("system memberships")
        constraints = [
            models.UniqueConstraint(
                fields=["structure", "system"], name="structure_systems_unique"
            ),
            models.UniqueConstraint(
                fields=["structure"],
                condition=models.Q(is_primary=True),
                name="structure_systems_one_primary",
            ),
        ]

    def __str__(self) -> str:
        return str(self.system)


class StructureRegion(models.Model):
    structure = models.ForeignKey(
        AnatomicalStructure, on_delete=models.CASCADE, related_name="region_links"
    )
    region = models.ForeignKey(
        AnatomicalRegion, on_delete=models.PROTECT, related_name="+", verbose_name=_("region")
    )
    is_primary = models.BooleanField(_("primary"), default=False)

    class Meta:
        db_table = "structure_regions"
        ordering = ["-is_primary", "region__display_order"]
        verbose_name = _("region membership")
        verbose_name_plural = _("region memberships")
        constraints = [
            models.UniqueConstraint(
                fields=["structure", "region"], name="structure_regions_unique"
            ),
            models.UniqueConstraint(
                fields=["structure"],
                condition=models.Q(is_primary=True),
                name="structure_regions_one_primary",
            ),
        ]

    def __str__(self) -> str:
        return str(self.region)


class StructureName(TimeStampedModel):
    """Nombre de una estructura en un idioma (español, inglés o latín)."""

    structure = models.ForeignKey(
        AnatomicalStructure, on_delete=models.CASCADE, related_name="names"
    )
    language = models.CharField(_("language"), max_length=2, choices=NameLanguage.choices)
    name_type = models.CharField(
        _("name type"), max_length=16, choices=NameType.choices, default=NameType.PREFERRED
    )
    text = models.CharField(_("name"), max_length=255)
    source = models.ForeignKey(
        "references.BibliographicSource",
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="+",
        verbose_name=_("terminology source"),
    )
    source_locator = models.CharField(
        _("location in the source"),
        max_length=100,
        blank=True,
        help_text=_("Term identifier, page or section."),
    )

    class Meta:
        db_table = "structure_names"
        ordering = ["language", "name_type", "text"]
        verbose_name = _("structure name")
        verbose_name_plural = _("structure names")
        constraints = [
            models.UniqueConstraint(
                "structure", "language", Lower("text"), name="structure_names_unique_text"
            ),
            models.UniqueConstraint(
                fields=["structure", "language"],
                condition=models.Q(name_type=NameType.PREFERRED),
                name="structure_names_one_preferred",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.text} ({self.language})"

    def clean(self) -> None:
        super().clean()
        self.text = " ".join(self.text.split())


class StructureExternalId(models.Model):
    """Identificador en una terminología u ontología externa (TA2, FMA...)."""

    structure = models.ForeignKey(
        AnatomicalStructure, on_delete=models.CASCADE, related_name="external_ids"
    )
    system = models.CharField(_("system"), max_length=8, choices=ExternalIdSystem.choices)
    value = models.CharField(_("identifier"), max_length=64)
    notes = models.CharField(_("notes"), max_length=255, blank=True)

    class Meta:
        db_table = "structure_external_ids"
        ordering = ["system", "value"]
        verbose_name = _("external identifier")
        verbose_name_plural = _("external identifiers")
        constraints = [
            models.UniqueConstraint(
                fields=["system", "value"], name="structure_external_ids_unique"
            ),
        ]

    def __str__(self) -> str:
        return f"{self.system}:{self.value}"


class StructureHierarchy(models.Model):
    """Arista padre-hijo. Pertenece a la unidad editorial del hijo."""

    parent = models.ForeignKey(
        AnatomicalStructure,
        on_delete=models.PROTECT,
        related_name="child_links",
        verbose_name=_("parent structure"),
    )
    child = models.ForeignKey(
        AnatomicalStructure,
        on_delete=models.CASCADE,
        related_name="parent_links",
        verbose_name=_("child structure"),
    )
    hierarchy_type = models.CharField(
        _("hierarchy type"),
        max_length=8,
        choices=HierarchyType.choices,
        default=HierarchyType.PART_OF,
    )
    display_order = models.PositiveSmallIntegerField(_("display order"), default=0)

    class Meta:
        db_table = "structure_hierarchies"
        ordering = ["display_order", "id"]
        verbose_name = _("hierarchy link")
        verbose_name_plural = _("hierarchy links")
        constraints = [
            models.UniqueConstraint(
                fields=["parent", "child", "hierarchy_type"], name="structure_hierarchies_unique"
            ),
            models.CheckConstraint(
                condition=~models.Q(parent=models.F("child")),
                name="structure_hierarchies_not_self",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.child} → {self.parent}"

    def clean(self) -> None:
        super().clean()
        if self.parent_id and self.child_id and creates_cycle(self.parent_id, self.child_id):
            raise ValidationError({"parent": _("This link would create a cycle in the hierarchy.")})


def creates_cycle(parent_id: uuid.UUID, child_id: uuid.UUID) -> bool:
    """True si ``parent`` ya desciende de ``child`` (la arista cerraría un ciclo)."""
    if parent_id == child_id:
        return True
    with connection.cursor() as cursor:
        cursor.execute(
            """
            WITH RECURSIVE descendants(id) AS (
                SELECT child_id FROM structure_hierarchies WHERE parent_id = %s
                UNION
                SELECT h.child_id
                FROM structure_hierarchies h
                JOIN descendants d ON h.parent_id = d.id
            )
            SELECT EXISTS (SELECT 1 FROM descendants WHERE id = %s)
            """,
            [child_id, parent_id],
        )
        return bool(cursor.fetchone()[0])
