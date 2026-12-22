"""Paquetes sin conexión de la app móvil, uno por modelo 3D aprobado (ADR 0043).

El contenido de un paquete es el mismo que sirve la API a la web: la ficha de cada estructura
del modelo (con jerarquía y revisión académica), sus relaciones, el manifiesto del visor, los
catálogos y las actividades de aprendizaje del modelo. Su versión es el SHA-256 del JSON
canónico, así que cambia exactamente cuando cambia el contenido.

Generarlo cuesta entre 0,1 y 0,6 s con los modelos actuales; se guarda en la caché durante
``PACK_CACHE_SECONDS`` (el contenido publicado puede tardar ese tiempo en llegar a la app).
"""

import hashlib
import json
from collections import defaultdict
from dataclasses import dataclass
from typing import Any
from uuid import UUID

from django.core.cache import cache
from django.core.serializers.json import DjangoJSONEncoder
from django.db.models import Q, QuerySet

from apps.anatomy.api import serializers as anatomy_serializers
from apps.anatomy.api.cards import relation_view, sort_relations, structure_card
from apps.anatomy.api.views import published_counts, published_region_totals
from apps.anatomy.models import (
    AnatomicalRegion,
    AnatomicalSystem,
    PublishedHierarchyEdge,
    PublishedRelationship,
    PublishedStructure,
    RelationshipType,
)
from apps.assets.api import ManifestSerializer, approved_assets
from apps.assets.choices import AssetType
from apps.assets.models import AnatomicalAsset
from apps.assets.services import build_manifest
from apps.learning.api.serializers import LearningItemDetailSerializer
from apps.learning.choices import LearningKind
from apps.learning.models import PublishedLearningItem

FORMAT_VERSION = 1
PACK_CACHE_SECONDS = 600
# Los casos clínicos se resuelven en el servidor (ADR 0040): no viajan en los paquetes.
OFFLINE_KINDS = (LearningKind.LESSON, LearningKind.TOUR, LearningKind.DISSECTION)


@dataclass(frozen=True)
class PackContent:
    body: bytes
    version: str
    structures: int
    activities: int


def pack_assets() -> QuerySet[AnatomicalAsset]:
    """Modelos 3D aprobados (los mismos que lista la web)."""
    return approved_assets().filter(asset_type=AssetType.MODEL_3D).order_by("title", "version")


def _hierarchy(ids: list[UUID]) -> tuple[dict[UUID, list], dict[UUID, list]]:
    parents: dict[UUID, list] = defaultdict(list)
    children: dict[UUID, list] = defaultdict(list)
    for edge in PublishedHierarchyEdge.objects.filter(
        child_id__in=ids, parent__published__isnull=False
    ).select_related("parent__published"):
        parents[edge.child_id].append(edge)
    for edge in PublishedHierarchyEdge.objects.filter(
        parent_id__in=ids, child__published__isnull=False
    ).select_related("child__published"):
        children[edge.parent_id].append(edge)
    return parents, children


def _relations(ids: list[UUID]) -> dict[str, list[dict[str, Any]]]:
    wanted = set(ids)
    kinds = {kind.code: kind for kind in RelationshipType.objects.all()}
    items: dict[UUID, list[dict[str, Any]]] = defaultdict(list)
    relationships = PublishedRelationship.objects.filter(
        Q(source_id__in=ids) | Q(target_id__in=ids),
        source__published__isnull=False,
        target__published__isnull=False,
    ).select_related("source__published", "target__published")
    for relationship in relationships:
        kind = kinds[relationship.relationship_type_id]
        for end in {relationship.source_id, relationship.target_id} & wanted:
            items[end].append(relation_view(relationship, end, kind))
    serializer = anatomy_serializers.StructureRelationSerializer
    return {
        str(structure_id): serializer(sort_relations(items[structure_id]), many=True).data
        for structure_id in ids
    }


def build_content(asset: AnatomicalAsset) -> dict[str, Any]:
    manifest = ManifestSerializer(build_manifest(asset)).data
    ids = sorted({UUID(str(node["structure_id"])) for node in manifest["nodes"]})
    parents, children = _hierarchy(ids)
    card = anatomy_serializers.StructureCardSerializer
    structures = [
        card(structure_card(item, parents[item.structure_id], children[item.structure_id])).data
        for item in PublishedStructure.objects.filter(structure_id__in=ids).order_by(
            "name_es", "structure_id"
        )
    ]
    activities = PublishedLearningItem.objects.filter(
        asset_id=asset.id, kind__in=OFFLINE_KINDS
    ).order_by("title_es", "slug")
    return {
        "format_version": FORMAT_VERSION,
        "asset_id": str(asset.id),
        "manifest": manifest,
        "structures": structures,
        "relations": _relations(ids),
        "systems": anatomy_serializers.SystemSerializer(
            AnatomicalSystem.objects.filter(is_active=True),
            many=True,
            context={"counts": published_counts("system_codes")},
        ).data,
        "regions": anatomy_serializers.RegionSerializer(
            AnatomicalRegion.objects.filter(is_active=True),
            many=True,
            context={
                "counts": published_counts("region_codes"),
                "totals": published_region_totals(),
            },
        ).data,
        "relationship_types": anatomy_serializers.RelationshipTypeSerializer(
            RelationshipType.objects.all(), many=True
        ).data,
        # Los paquetes son públicos: las actividades Plus van como muestra (ADR 0048).
        "activities": LearningItemDetailSerializer(
            activities, many=True, context={"plus": False}
        ).data,
    }


def pack_content(asset: AnatomicalAsset) -> PackContent:
    """Contenido del paquete serializado (JSON canónico) y su versión, con caché."""
    key = f"offline:pack:{FORMAT_VERSION}:{asset.id}:{asset.version}"
    cached = cache.get(key)
    if cached is not None:
        return cached
    content = build_content(asset)
    body = json.dumps(
        content, cls=DjangoJSONEncoder, ensure_ascii=False, separators=(",", ":"), sort_keys=True
    ).encode()
    pack = PackContent(
        body=body,
        version=hashlib.sha256(body).hexdigest(),
        structures=len(content["structures"]),
        activities=len(content["activities"]),
    )
    cache.set(key, pack, PACK_CACHE_SECONDS)
    return pack
