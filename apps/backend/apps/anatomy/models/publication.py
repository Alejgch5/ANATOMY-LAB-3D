"""Versiones y modelo de lectura publicado (ADR 0012).

La edición trabaja sobre las tablas «vivas». Al publicar, el servicio editorial
guarda una instantánea inmutable en ``content_versions`` y actualiza estas tablas de
lectura, que son lo único que consulta la API pública. Así los estudiantes nunca ven
cambios sin revisar, aunque haya una revisión en curso.
"""

from django.conf import settings
from django.contrib.postgres.fields import ArrayField
from django.contrib.postgres.indexes import GinIndex
from django.core.serializers.json import DjangoJSONEncoder
from django.db import models
from django.utils.translation import gettext_lazy as _

from apps.core.editorial import PublishedReviewState

from ..choices import HierarchyType, VersionAction, VersionedEntityType
from .catalogs import RelationshipType
from .relationships import StructureRelationship
from .structures import AnatomicalStructure


class ContentVersion(models.Model):
    """Instantánea inmutable de una unidad editorial en una publicación o retirada."""

    entity_type = models.CharField(
        _("entity type"), max_length=16, choices=VersionedEntityType.choices
    )
    entity_id = models.UUIDField(_("entity id"))
    version = models.PositiveIntegerField(_("version"))
    action = models.CharField(_("action"), max_length=12, choices=VersionAction.choices)
    snapshot = models.JSONField(_("snapshot"), encoder=DjangoJSONEncoder)
    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
        verbose_name=_("actor"),
    )
    note = models.TextField(_("note"), blank=True)
    created_at = models.DateTimeField(_("date"), auto_now_add=True)

    class Meta:
        db_table = "content_versions"
        ordering = ["-created_at", "-id"]
        verbose_name = _("content version")
        verbose_name_plural = _("content versions")
        indexes = [
            models.Index(fields=["entity_type", "entity_id"], name="content_versions_entity_idx"),
        ]
        constraints = [
            models.UniqueConstraint(
                fields=["entity_type", "entity_id", "version", "action"],
                name="content_versions_unique",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.entity_type} {self.entity_id} v{self.version} ({self.action})"


class PublishedStructure(PublishedReviewState):
    """Versión publicada de una estructura: lo que ve la API pública."""

    structure = models.OneToOneField(
        AnatomicalStructure, on_delete=models.CASCADE, primary_key=True, related_name="published"
    )
    version = models.PositiveIntegerField()
    code = models.CharField(max_length=16, unique=True)
    structure_type = models.CharField(max_length=20)
    layer = models.CharField(max_length=24, blank=True)
    precision_level = models.PositiveSmallIntegerField()
    name_es = models.CharField(max_length=255)
    name_en = models.CharField(max_length=255)
    name_la = models.CharField(max_length=255, blank=True)
    search_text = models.TextField()
    system_codes = ArrayField(models.CharField(max_length=64), default=list)
    region_codes = ArrayField(models.CharField(max_length=64), default=list)
    card = models.JSONField(encoder=DjangoJSONEncoder)
    is_fictitious = models.BooleanField(default=False)
    published_at = models.DateTimeField()

    class Meta:
        db_table = "published_structures"
        ordering = ["name_es"]
        indexes = [
            models.Index(fields=["structure_type"], name="published_structures_type_idx"),
            models.Index(fields=["name_es"], name="published_structures_name_idx"),
            GinIndex(fields=["system_codes"], name="published_structures_sys_gin"),
            GinIndex(fields=["region_codes"], name="published_structures_reg_gin"),
            GinIndex(
                fields=["search_text"],
                opclasses=["gin_trgm_ops"],
                name="published_structures_trgm",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.code} · {self.name_es} (v{self.version})"


class PublishedHierarchyEdge(models.Model):
    child = models.ForeignKey(AnatomicalStructure, on_delete=models.CASCADE, related_name="+")
    parent = models.ForeignKey(AnatomicalStructure, on_delete=models.CASCADE, related_name="+")
    hierarchy_type = models.CharField(max_length=8, choices=HierarchyType.choices)
    display_order = models.PositiveSmallIntegerField(default=0)

    class Meta:
        db_table = "published_hierarchy"
        ordering = ["display_order", "id"]
        indexes = [models.Index(fields=["parent"], name="published_hierarchy_parent_idx")]
        constraints = [
            models.UniqueConstraint(
                fields=["child", "parent", "hierarchy_type"], name="published_hierarchy_unique"
            ),
        ]

    def __str__(self) -> str:
        return f"{self.child_id} {self.hierarchy_type} {self.parent_id}"


class PublishedRelationship(PublishedReviewState):
    """Versión publicada de una relación. Solo es visible si ambos extremos lo son."""

    relationship = models.OneToOneField(
        StructureRelationship,
        on_delete=models.CASCADE,
        primary_key=True,
        related_name="published",
    )
    version = models.PositiveIntegerField()
    source = models.ForeignKey(AnatomicalStructure, on_delete=models.CASCADE, related_name="+")
    target = models.ForeignKey(AnatomicalStructure, on_delete=models.CASCADE, related_name="+")
    relationship_type = models.ForeignKey(
        RelationshipType, on_delete=models.PROTECT, related_name="+"
    )
    modality = models.CharField(max_length=16, blank=True)
    data = models.JSONField(encoder=DjangoJSONEncoder)
    is_fictitious = models.BooleanField(default=False)
    published_at = models.DateTimeField()

    class Meta:
        db_table = "published_relationships"
        ordering = ["relationship_type__display_order", "published_at"]
        indexes = [
            models.Index(fields=["source"], name="published_rel_source_idx"),
            models.Index(fields=["target"], name="published_rel_target_idx"),
        ]

    def __str__(self) -> str:
        return f"{self.source_id} {self.relationship_type_id} {self.target_id} (v{self.version})"


class PublishedVariant(models.Model):
    """Variante incluida en la versión publicada de su estructura.

    ``variant_id`` no es una clave foránea: la variante puede borrarse en una revisión
    en borrador sin alterar lo publicado.
    """

    variant_id = models.UUIDField(primary_key=True)
    structure = models.ForeignKey(AnatomicalStructure, on_delete=models.CASCADE, related_name="+")
    display_order = models.PositiveSmallIntegerField(default=0)
    data = models.JSONField(encoder=DjangoJSONEncoder)

    class Meta:
        db_table = "published_variants"
        ordering = ["display_order", "variant_id"]

    def __str__(self) -> str:
        return str(self.variant_id)


class PublishedTerm(models.Model):
    """Glosario de la biblioteca (Fase 5): cada término de la terminología publicada.

    ``normalized`` (minúsculas y sin tildes) ordena y busca; ``initial`` es su primera
    letra (a-z) o «#» para el resto, y sirve para el índice alfabético.
    """

    structure = models.ForeignKey(
        AnatomicalStructure, on_delete=models.CASCADE, related_name="published_terms"
    )
    language = models.CharField(max_length=2)
    term_type = models.CharField(max_length=16)
    text = models.CharField(max_length=255)
    normalized = models.CharField(max_length=255)
    initial = models.CharField(max_length=1)
    is_fictitious = models.BooleanField(default=False)

    class Meta:
        db_table = "published_terms"
        ordering = ["normalized", "language", "id"]
        indexes = [
            models.Index(fields=["initial", "normalized"], name="published_terms_initial_idx"),
            GinIndex(
                fields=["normalized"], opclasses=["gin_trgm_ops"], name="published_terms_trgm"
            ),
        ]

    def __str__(self) -> str:
        return f"{self.text} ({self.language})"
