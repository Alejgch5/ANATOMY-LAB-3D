"""Serializadores de la API pública (solo lectura, salvo los reportes de errores).

Los textos se devuelven en todos los idiomas ({"es": ..., "en": ...}); el cliente elige
cuál mostrar. Los datos proceden de las tablas de lectura publicadas (ADR 0012).
"""

from typing import Any

from django.utils.translation import gettext_lazy as _
from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from apps.core.editorial import AcademicStatus

from ..choices import (
    AnatomicalLayer,
    DetailKind,
    EntityType,
    ExternalIdSystem,
    HierarchyType,
    LandmarkType,
    NameLanguage,
    NameType,
    RelationDirection,
    RelationshipCategory,
    RelationshipModality,
    ReportCategory,
    StructureType,
)
from ..models import ContentReport, PublishedStructure
from ..rules import ALLOWED_MODALITIES


class BilingualTextSerializer(serializers.Serializer):
    es = serializers.CharField(allow_blank=True)
    en = serializers.CharField(allow_blank=True)


class TrilingualNameSerializer(serializers.Serializer):
    es = serializers.CharField(allow_blank=True)
    en = serializers.CharField(allow_blank=True)
    la = serializers.CharField(allow_blank=True)


def trilingual(obj, prefix: str = "name") -> dict[str, str]:
    return {language: getattr(obj, f"{prefix}_{language}") for language in ("es", "en", "la")}


# --- Catálogos ------------------------------------------------------------------------------


class CatalogEntrySerializer(serializers.Serializer):
    code = serializers.CharField()
    name = serializers.SerializerMethodField()
    description = serializers.SerializerMethodField()
    display_order = serializers.IntegerField()

    @extend_schema_field(TrilingualNameSerializer)
    def get_name(self, obj) -> dict[str, str]:
        return trilingual(obj)

    @extend_schema_field(BilingualTextSerializer)
    def get_description(self, obj) -> dict[str, str]:
        return {"es": obj.description_es, "en": obj.description_en}


class CountedCatalogEntrySerializer(CatalogEntrySerializer):
    structure_count = serializers.SerializerMethodField(
        help_text="Estructuras publicadas en esta categoría."
    )

    def get_structure_count(self, obj) -> int:
        return self.context.get("counts", {}).get(obj.code, 0)


class SystemSerializer(CountedCatalogEntrySerializer):
    pass


class RegionSerializer(CountedCatalogEntrySerializer):
    parent = serializers.CharField(source="parent_id", allow_null=True)
    total_structure_count = serializers.SerializerMethodField(
        help_text="Estructuras publicadas en esta región o en sus subregiones (sin repetir)."
    )

    def get_total_structure_count(self, obj) -> int:
        return self.context.get("totals", {}).get(obj.code, 0)


class DisciplineSerializer(CatalogEntrySerializer):
    pass


class RelationshipTypeSerializer(serializers.Serializer):
    code = serializers.CharField()
    inverse_code = serializers.CharField()
    category = serializers.ChoiceField(choices=RelationshipCategory.choices)
    is_symmetric = serializers.BooleanField()
    label = serializers.SerializerMethodField()
    inverse_label = serializers.SerializerMethodField()
    description = serializers.SerializerMethodField()
    allowed_modalities = serializers.SerializerMethodField()

    @extend_schema_field(BilingualTextSerializer)
    def get_label(self, obj) -> dict[str, str]:
        return {"es": obj.label_es, "en": obj.label_en}

    @extend_schema_field(BilingualTextSerializer)
    def get_inverse_label(self, obj) -> dict[str, str]:
        return {"es": obj.inverse_label_es, "en": obj.inverse_label_en}

    @extend_schema_field(BilingualTextSerializer)
    def get_description(self, obj) -> dict[str, str]:
        return {"es": obj.description_es, "en": obj.description_en}

    @extend_schema_field(
        serializers.ListField(child=serializers.ChoiceField(choices=RelationshipModality.choices))
    )
    def get_allowed_modalities(self, obj) -> list[str]:
        return sorted(ALLOWED_MODALITIES.get(obj.code, ()))


# --- Estructuras -------------------------------------------------------------------------------


class StructureSummarySerializer(serializers.ModelSerializer):
    id = serializers.UUIDField(source="structure_id")
    type = serializers.ChoiceField(source="structure_type", choices=StructureType.choices)
    layer = serializers.SerializerMethodField()
    name = serializers.SerializerMethodField()
    systems = serializers.ListField(source="system_codes", child=serializers.CharField())
    regions = serializers.ListField(source="region_codes", child=serializers.CharField())

    class Meta:
        model = PublishedStructure
        fields = (
            "id",
            "code",
            "type",
            "layer",
            "precision_level",
            "name",
            "systems",
            "regions",
            "version",
            "is_fictitious",
        )

    @extend_schema_field(serializers.ChoiceField(choices=AnatomicalLayer.choices, allow_null=True))
    def get_layer(self, obj) -> str | None:
        return obj.layer or None

    @extend_schema_field(TrilingualNameSerializer)
    def get_name(self, obj) -> dict[str, str]:
        return trilingual(obj)


class NamesOfLanguageSerializer(serializers.Serializer):
    preferred = serializers.CharField(allow_blank=True)
    synonyms = serializers.ListField(child=serializers.CharField())
    eponyms = serializers.ListField(child=serializers.CharField())
    abbreviations = serializers.ListField(child=serializers.CharField())
    obsolete = serializers.ListField(child=serializers.CharField())


class StructureNamesSerializer(serializers.Serializer):
    es = NamesOfLanguageSerializer()
    en = NamesOfLanguageSerializer()
    la = NamesOfLanguageSerializer()


class SourceReferenceSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    type = serializers.CharField()
    citation = serializers.CharField()
    title = serializers.CharField()
    authors = serializers.CharField(allow_blank=True)
    year = serializers.IntegerField(allow_null=True)
    doi = serializers.CharField(allow_blank=True)
    pmid = serializers.CharField(allow_blank=True)
    isbn = serializers.CharField(allow_blank=True)
    url = serializers.CharField(allow_blank=True)
    is_fictitious = serializers.BooleanField()


class TerminologyEntrySerializer(serializers.Serializer):
    language = serializers.ChoiceField(choices=NameLanguage.choices)
    type = serializers.ChoiceField(choices=NameType.choices)
    text = serializers.CharField()
    source = SourceReferenceSerializer(allow_null=True)
    source_locator = serializers.CharField(allow_blank=True)


class CitationSerializer(serializers.Serializer):
    source = SourceReferenceSerializer()
    scope = serializers.CharField(allow_blank=True)
    locator = serializers.CharField(allow_blank=True)
    landmark_id = serializers.UUIDField(allow_null=True)
    variant_id = serializers.UUIDField(allow_null=True)


class MembershipSerializer(serializers.Serializer):
    code = serializers.CharField()
    is_primary = serializers.BooleanField()


class LandmarkReferenceSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    type = serializers.ChoiceField(choices=LandmarkType.choices)
    name = TrilingualNameSerializer()


class LandmarkSerializer(LandmarkReferenceSerializer):
    description = BilingualTextSerializer()
    is_palpable = serializers.BooleanField(allow_null=True)


class VariantContentSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    title = BilingualTextSerializer()
    description = BilingualTextSerializer()
    prevalence_percent = serializers.DecimalField(max_digits=5, decimal_places=2, allow_null=True)
    clinical_significance = BilingualTextSerializer()


class StructureDetailsSerializer(serializers.Serializer):
    """Atributos propios del tipo. Solo aparecen los campos de ese tipo (``kind``)."""

    kind = serializers.ChoiceField(choices=DetailKind.choices)
    action = BilingualTextSerializer(required=False)
    roots = serializers.CharField(required=False, allow_null=True)
    fiber_type = serializers.CharField(required=False, allow_null=True)
    trajectory = BilingualTextSerializer(required=False)
    bone_shape = serializers.CharField(required=False, allow_null=True)
    joint_class = serializers.CharField(required=False, allow_null=True)
    synovial_subtype = serializers.CharField(required=False, allow_null=True)
    capsule = BilingualTextSerializer(required=False)
    axes = BilingualTextSerializer(required=False)
    movements = BilingualTextSerializer(required=False)
    stability = BilingualTextSerializer(required=False)
    articular_surfaces = LandmarkReferenceSerializer(many=True, required=False)
    location = BilingualTextSerializer(required=False)
    ligament_type = serializers.CharField(required=False, allow_null=True)

    def to_representation(self, instance: dict) -> dict:
        # Solo los campos del tipo de detalle (``kind``), sin los de otros tipos.
        data = super().to_representation(instance)
        return {key: value for key, value in data.items() if key in instance}


class ExternalIdSerializer(serializers.Serializer):
    system = serializers.ChoiceField(choices=ExternalIdSystem.choices)
    value = serializers.CharField()


class HierarchyNeighbourSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    code = serializers.CharField()
    type = serializers.ChoiceField(choices=StructureType.choices)
    name = TrilingualNameSerializer()
    hierarchy_type = serializers.ChoiceField(choices=HierarchyType.choices)


class AcademicReviewStateSerializer(serializers.Serializer):
    """Revisión académica de la versión publicada (ADR 0032). ``PENDING``: publicada sin
    revisar todavía; ``CHANGES_REQUESTED``: devuelta para corrección; ``NOT_APPLICABLE``:
    datos ficticios."""

    status = serializers.ChoiceField(choices=AcademicStatus.choices)
    reviewed_at = serializers.DateTimeField(allow_null=True)


def academic_review(published: Any) -> dict[str, Any]:
    return {"status": published.academic_status, "reviewed_at": published.academic_reviewed_at}


class StructureCardSerializer(serializers.Serializer):
    """Ficha anatómica completa de la versión publicada."""

    id = serializers.UUIDField()
    code = serializers.CharField()
    version = serializers.IntegerField()
    type = serializers.ChoiceField(choices=StructureType.choices)
    layer = serializers.ChoiceField(choices=AnatomicalLayer.choices, allow_null=True)
    precision_level = serializers.IntegerField()
    names = StructureNamesSerializer()
    terminology = TerminologyEntrySerializer(many=True)
    description = BilingualTextSerializer()
    function = BilingualTextSerializer()
    clinical_notes = BilingualTextSerializer()
    systems = MembershipSerializer(many=True)
    regions = MembershipSerializer(many=True)
    parents = HierarchyNeighbourSerializer(many=True)
    children = HierarchyNeighbourSerializer(many=True)
    details = StructureDetailsSerializer(allow_null=True)
    landmarks = LandmarkSerializer(many=True)
    variants = VariantContentSerializer(many=True)
    external_ids = ExternalIdSerializer(many=True)
    citations = CitationSerializer(many=True)
    is_fictitious = serializers.BooleanField()
    academic_review = AcademicReviewStateSerializer()
    published_at = serializers.DateTimeField()


# --- Relaciones y variantes ------------------------------------------------------------------


class RelatedStructureSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    code = serializers.CharField()
    type = serializers.ChoiceField(choices=StructureType.choices)
    name = TrilingualNameSerializer()


class RelationContextSerializer(serializers.Serializer):
    region = serializers.CharField(allow_null=True)
    note = BilingualTextSerializer()


class StructureRelationSerializer(serializers.Serializer):
    """Relación vista desde la estructura consultada (con el tipo inverso si es entrante)."""

    id = serializers.UUIDField()
    type = serializers.CharField(help_text="Tipo desde esta estructura (canónico o inverso).")
    canonical_type = serializers.CharField()
    direction = serializers.ChoiceField(choices=RelationDirection.choices)
    category = serializers.ChoiceField(choices=RelationshipCategory.choices)
    label = BilingualTextSerializer()
    related_structure = RelatedStructureSerializer()
    modality = serializers.ChoiceField(choices=RelationshipModality.choices, allow_null=True)
    structure_landmark = LandmarkReferenceSerializer(allow_null=True)
    related_landmark = LandmarkReferenceSerializer(allow_null=True)
    context = RelationContextSerializer()
    description = BilingualTextSerializer()
    citations = CitationSerializer(many=True)
    version = serializers.IntegerField()
    is_fictitious = serializers.BooleanField()
    academic_review = AcademicReviewStateSerializer()


class VariantSerializer(VariantContentSerializer):
    structure = RelatedStructureSerializer()
    citations = CitationSerializer(many=True)


# --- Reportes -------------------------------------------------------------------------------


class ContentReportCreateSerializer(serializers.ModelSerializer):
    target_type = serializers.ChoiceField(choices=EntityType.choices, write_only=True)
    target_id = serializers.UUIDField(write_only=True)

    class Meta:
        model = ContentReport
        fields = ("id", "target_type", "target_id", "category", "message", "status", "created_at")
        read_only_fields = ("id", "status", "created_at")
        extra_kwargs = {"category": {"choices": ReportCategory.choices}}

    def validate_message(self, value: str) -> str:
        value = value.strip()
        if not value:
            raise serializers.ValidationError(_("Describe the problem you found."))
        return value

    def validate(self, attrs: dict) -> dict:
        from ..models import AnatomicalStructure, StructureRelationship

        model = (
            AnatomicalStructure
            if attrs["target_type"] == EntityType.STRUCTURE
            else StructureRelationship
        )
        target = model.objects.filter(pk=attrs.pop("target_id"), is_live=True).first()
        if target is None:
            raise serializers.ValidationError(
                {"target_id": [_("Only published content can be reported.")]}
            )
        field = "structure" if model is AnatomicalStructure else "relationship"
        attrs.pop("target_type")
        attrs[field] = target
        return attrs
