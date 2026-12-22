"""API de contenido sin conexión (/api/v1/offline/, ADR 0043). Lectura pública, como el atlas."""

from django.http import HttpResponse
from django.shortcuts import get_object_or_404
from django.utils.decorators import method_decorator
from django.views.decorators.gzip import gzip_page
from drf_spectacular.utils import OpenApiResponse, extend_schema
from rest_framework import serializers
from rest_framework.permissions import AllowAny
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.anatomy.api import serializers as anatomy
from apps.assets.api import (
    ManifestFileSerializer,
    ManifestProvenanceSerializer,
    ManifestSerializer,
)
from apps.assets.models import AnatomicalAsset
from apps.core.exceptions import ErrorResponseSerializer
from apps.learning.api.serializers import LearningItemDetailSerializer

from .packs import FORMAT_VERSION, pack_assets, pack_content

PUBLIC = (AllowAny,)
TAGS = ["offline"]


class PackSerializer(serializers.Serializer):
    id = serializers.UUIDField(help_text="Identificador del modelo 3D.")
    title = serializers.CharField()
    asset_version = serializers.CharField(help_text="Versión del modelo 3D.")
    region = serializers.CharField(allow_null=True)
    is_fictitious = serializers.BooleanField()
    content_version = serializers.CharField(
        help_text="SHA-256 del contenido: fichas, relaciones, catálogos y actividades."
    )
    content_bytes = serializers.IntegerField(help_text="Tamaño del contenido sin comprimir.")
    structures = serializers.IntegerField(help_text="Fichas que incluye.")
    activities = serializers.IntegerField(help_text="Actividades de aprendizaje que incluye.")
    format_version = serializers.IntegerField(help_text="Versión del formato del contenido.")
    files = ManifestFileSerializer(many=True, help_text="Archivos del modelo por nivel de detalle.")
    provenance = ManifestProvenanceSerializer()


class PackContentSerializer(serializers.Serializer):
    """Contenido del paquete (documentado para el cliente generado; se sirve ya serializado)."""

    format_version = serializers.IntegerField()
    asset_id = serializers.UUIDField()
    manifest = ManifestSerializer()
    structures = anatomy.StructureCardSerializer(many=True)
    relations = serializers.DictField(
        child=anatomy.StructureRelationSerializer(many=True),
        help_text="Relaciones de cada estructura del paquete, por su identificador.",
    )
    systems = anatomy.SystemSerializer(many=True)
    regions = anatomy.RegionSerializer(many=True)
    relationship_types = anatomy.RelationshipTypeSerializer(many=True)
    activities = LearningItemDetailSerializer(many=True)


def describe(asset: AnatomicalAsset) -> dict:
    content = pack_content(asset)
    provenance = asset.provenance
    return {
        "id": asset.id,
        "title": asset.title,
        "asset_version": asset.version,
        "region": asset.region_id,
        "is_fictitious": asset.is_fictitious,
        "content_version": content.version,
        "content_bytes": len(content.body),
        "structures": content.structures,
        "activities": content.activities,
        "format_version": FORMAT_VERSION,
        "files": [
            {
                "lod": file.lod,
                "format": file.file_format,
                "url": file.url,
                "size_bytes": file.size_bytes,
                "checksum_sha256": file.checksum_sha256 or None,
                "compression": file.compression or None,
            }
            for file in sorted(asset.files.all(), key=lambda file: file.lod)
        ],
        "provenance": {
            "code": provenance.code,
            "license": provenance.license_label,
            "license_url": provenance.license_url or None,
            "attribution": provenance.attribution_text,
        },
    }


def etag_matches(header: str | None, version: str) -> bool:
    """Comparación débil de If-None-Match (RFC 9110): la compresión gzip marca el ETag como
    débil (W/), pero el contenido descomprimido es el mismo."""
    if not header:
        return False
    tags = [tag.strip() for tag in header.split(",")]
    return any(tag == "*" or tag.removeprefix("W/").strip('"') == version for tag in tags)


@extend_schema(tags=TAGS, summary="Paquetes sin conexión disponibles")
class PackListView(APIView):
    permission_classes = PUBLIC

    @extend_schema(responses={200: PackSerializer(many=True)})
    def get(self, request: Request) -> Response:
        packs = [describe(asset) for asset in pack_assets()]
        return Response(PackSerializer(packs, many=True).data)


@extend_schema(tags=TAGS, summary="Paquete sin conexión de un modelo 3D")
class PackDetailView(APIView):
    permission_classes = PUBLIC

    @extend_schema(responses={200: PackSerializer, 404: ErrorResponseSerializer})
    def get(self, request: Request, id) -> Response:
        return Response(PackSerializer(describe(get_object_or_404(pack_assets(), pk=id))).data)


@extend_schema(tags=TAGS, summary="Contenido de un paquete sin conexión")
@method_decorator(gzip_page, name="dispatch")
class PackContentView(APIView):
    """JSON canónico del paquete. Su SHA-256 es ``content_version`` (también en ``ETag``)."""

    permission_classes = PUBLIC

    @extend_schema(
        responses={
            200: PackContentSerializer,
            304: OpenApiResponse(description="Sin cambios desde la versión indicada."),
            404: ErrorResponseSerializer,
        }
    )
    def get(self, request: Request, id) -> HttpResponse:
        content = pack_content(get_object_or_404(pack_assets(), pk=id))
        if etag_matches(request.headers.get("If-None-Match"), content.version):
            response = HttpResponse(status=304)
        else:
            response = HttpResponse(content.body, content_type="application/json")
        response["ETag"] = f'"{content.version}"'
        response["X-Content-SHA256"] = content.version
        return response
