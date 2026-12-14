"""API pública de activos 3D (/api/v1/anatomy/assets/...): solo activos aprobados."""

from typing import Any

import django_filters
from django.shortcuts import get_object_or_404
from drf_spectacular.utils import extend_schema, extend_schema_field
from rest_framework import generics, serializers
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from apps.anatomy.api.filters import region_with_descendants
from apps.anatomy.api.serializers import BilingualTextSerializer, TrilingualNameSerializer
from apps.anatomy.choices import AnatomicalLayer, StructureType
from apps.anatomy.models import PublishedStructure
from apps.core.exceptions import ErrorResponseSerializer

from .choices import AssetStatus, AssetType, FileFormat, Laterality, LevelOfDetail, MappingStatus
from .models import AnatomicalAsset
from .services import build_manifest

PUBLIC = (AllowAny,)
TAGS = ["anatomy"]


class AssetFileSerializer(serializers.Serializer):
    lod = serializers.ChoiceField(choices=LevelOfDetail.choices)
    format = serializers.ChoiceField(source="file_format", choices=FileFormat.choices)
    url = serializers.CharField(allow_null=True)
    size_bytes = serializers.IntegerField(allow_null=True)
    checksum_sha256 = serializers.CharField(allow_blank=True)
    compression = serializers.CharField(allow_blank=True)


class AssetAttributionSerializer(serializers.Serializer):
    code = serializers.CharField()
    license = serializers.CharField(source="license_label")
    license_url = serializers.CharField(allow_blank=True)
    attribution = serializers.CharField(source="attribution_text")


class AssetSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    title = serializers.CharField()
    type = serializers.ChoiceField(source="asset_type", choices=AssetType.choices)
    alt_text = serializers.SerializerMethodField(help_text="Texto alternativo (imágenes).")
    caption = serializers.SerializerMethodField(help_text="Pie de imagen.")
    region = serializers.CharField(source="region_id", allow_null=True)
    layer = serializers.SerializerMethodField()
    version = serializers.CharField()
    files = AssetFileSerializer(many=True)
    provenance = AssetAttributionSerializer()
    is_fictitious = serializers.BooleanField()

    @extend_schema_field(serializers.ChoiceField(choices=AnatomicalLayer.choices, allow_null=True))
    def get_layer(self, obj: AnatomicalAsset) -> str | None:
        return obj.layer or None

    @extend_schema_field(BilingualTextSerializer)
    def get_alt_text(self, obj: AnatomicalAsset) -> dict[str, str]:
        return {"es": obj.alt_text_es, "en": obj.alt_text_en}

    @extend_schema_field(BilingualTextSerializer)
    def get_caption(self, obj: AnatomicalAsset) -> dict[str, str]:
        return {"es": obj.caption_es, "en": obj.caption_en}


class AssetNodeSerializer(serializers.Serializer):
    node = serializers.CharField()
    laterality = serializers.ChoiceField(choices=Laterality.choices)


class StructureAssetSerializer(serializers.Serializer):
    asset = AssetSerializer()
    nodes = AssetNodeSerializer(many=True)


class ManifestFileSerializer(serializers.Serializer):
    lod = serializers.ChoiceField(choices=LevelOfDetail.choices)
    format = serializers.ChoiceField(choices=FileFormat.choices)
    url = serializers.CharField(allow_null=True)
    size_bytes = serializers.IntegerField(allow_null=True)
    checksum_sha256 = serializers.CharField(allow_null=True)
    compression = serializers.CharField(allow_null=True)


class ManifestAssetSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    title = serializers.CharField()
    version = serializers.CharField()
    region = serializers.CharField(allow_null=True)
    layer = serializers.ChoiceField(choices=AnatomicalLayer.choices, allow_null=True)
    lods = serializers.ListField(child=serializers.ChoiceField(choices=LevelOfDetail.choices))
    files = ManifestFileSerializer(many=True)


class ManifestProvenanceSerializer(serializers.Serializer):
    code = serializers.CharField()
    license = serializers.CharField()
    license_url = serializers.CharField(allow_null=True)
    attribution = serializers.CharField()


class ManifestNodeSerializer(serializers.Serializer):
    node = serializers.CharField()
    structure_id = serializers.UUIDField()
    structure_code = serializers.CharField()
    structure_version = serializers.IntegerField()
    name = TrilingualNameSerializer()
    type = serializers.ChoiceField(choices=StructureType.choices)
    layer = serializers.ChoiceField(choices=AnatomicalLayer.choices, allow_null=True)
    laterality = serializers.ChoiceField(choices=Laterality.choices)
    systems = serializers.ListField(child=serializers.CharField())
    regions = serializers.ListField(child=serializers.CharField())


class ManifestSerializer(serializers.Serializer):
    manifest_version = serializers.IntegerField()
    asset = ManifestAssetSerializer()
    provenance = ManifestProvenanceSerializer()
    nodes = ManifestNodeSerializer(many=True)
    is_fictitious = serializers.BooleanField()


class AssetFilter(django_filters.FilterSet):
    region = django_filters.CharFilter(
        method="filter_region", label="Código de región (incluye sus subregiones)."
    )
    layer = django_filters.ChoiceFilter(choices=AnatomicalLayer.choices)
    type = django_filters.ChoiceFilter(
        field_name="asset_type", choices=AssetType.choices, label="Tipo de activo."
    )
    structure = django_filters.UUIDFilter(
        method="filter_structure",
        label="Activos con un nodo verificado de esta estructura (p. ej., sus imágenes).",
    )

    class Meta:
        model = AnatomicalAsset
        fields: list[str] = []

    def filter_region(self, queryset, name: str, value: str):
        return queryset.filter(region_id__in=region_with_descendants(value))

    def filter_structure(self, queryset, name: str, value):
        return queryset.filter(
            mappings__structure_id=value, mappings__status=MappingStatus.VERIFIED
        ).distinct()


def approved_assets():
    return (
        AnatomicalAsset.objects.filter(status=AssetStatus.APPROVED)
        .select_related("provenance")
        .prefetch_related("files")
    )


@extend_schema(tags=TAGS, summary="Activos 3D aprobados")
class AssetListView(generics.ListAPIView):
    permission_classes = PUBLIC
    serializer_class = AssetSerializer
    filterset_class = AssetFilter
    ordering_fields = ("title",)
    ordering = ("title", "version")

    def get_queryset(self):
        return approved_assets()


@extend_schema(
    tags=TAGS,
    summary="Manifiesto de un activo 3D",
    description=(
        "Correspondencia nodo ↔ estructura que usa el visor. Solo incluye nodos verificados "
        "de estructuras publicadas; un nodo ausente no es seleccionable."
    ),
    responses={200: ManifestSerializer, 404: ErrorResponseSerializer},
)
class AssetManifestView(generics.GenericAPIView):
    permission_classes = PUBLIC
    serializer_class = ManifestSerializer

    def get_queryset(self):
        # Solo los modelos 3D tienen manifiesto (las imágenes no se abren en el visor).
        return approved_assets().filter(asset_type=AssetType.MODEL_3D)

    def get(self, request, id) -> Response:
        asset = get_object_or_404(self.get_queryset(), pk=id)
        return Response(ManifestSerializer(build_manifest(asset)).data)


@extend_schema(
    tags=TAGS,
    summary="Activos 3D de una estructura",
    responses={200: StructureAssetSerializer(many=True), 404: ErrorResponseSerializer},
)
class StructureAssetsView(generics.ListAPIView):
    permission_classes = PUBLIC
    pagination_class = None
    filter_backends = ()
    serializer_class = StructureAssetSerializer

    def get_queryset(self):
        return AnatomicalAsset.objects.none()

    def list(self, request, *args, **kwargs) -> Response:
        published = get_object_or_404(PublishedStructure, structure_id=kwargs["id"])
        assets = (
            approved_assets()
            .filter(
                asset_type=AssetType.MODEL_3D,
                mappings__structure_id=published.structure_id,
                mappings__status=MappingStatus.VERIFIED,
            )
            .distinct()
        )
        items: list[dict[str, Any]] = []
        for asset in assets:
            nodes = asset.mappings.filter(
                structure_id=published.structure_id, status=MappingStatus.VERIFIED
            ).order_by("node_name")
            items.append(
                {
                    "asset": asset,
                    "nodes": [
                        {"node": node.node_name, "laterality": node.laterality} for node in nodes
                    ],
                }
            )
        return Response(self.get_serializer(items, many=True).data)
