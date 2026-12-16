"""API pública del módulo anatómico (/api/v1/anatomy/).

Lectura abierta, también para visitantes: el contenido anatómico fundamental es
gratuito (ADR 0016). Solo se sirve contenido publicado: las tablas de lectura nunca
contienen borradores ni revisiones en curso.
"""

from typing import Any
from uuid import UUID

from django.db import connection
from django.db.models import Q
from django.shortcuts import get_object_or_404
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import generics
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.throttling import ScopedRateThrottle

from apps.accounts.permissions import HasVerifiedEmailWhenRequired
from apps.core.exceptions import ErrorResponseSerializer

from ..choices import RelationDirection, RelationshipCategory
from ..models import (
    AnatomicalDiscipline,
    AnatomicalRegion,
    AnatomicalSystem,
    PublishedHierarchyEdge,
    PublishedRelationship,
    PublishedStructure,
    PublishedVariant,
    RelationshipType,
)
from . import serializers as s
from .filters import PublishedStructureFilter

PUBLIC = (AllowAny,)
TAGS = ["anatomy"]
ERROR = ErrorResponseSerializer


def published_counts(column: str) -> dict[str, int]:
    """Estructuras publicadas por código de sistema o de región."""
    assert column in ("system_codes", "region_codes")  # noqa: S101 - nombre fijo, no del usuario
    with connection.cursor() as cursor:
        cursor.execute(
            f"SELECT item.code, COUNT(*) FROM published_structures, "  # noqa: S608
            f"unnest({column}) AS item(code) GROUP BY item.code"
        )
        return dict(cursor.fetchall())


def published_region_totals() -> dict[str, int]:
    """Estructuras publicadas por región contando sus subregiones (cada estructura una vez)."""
    with connection.cursor() as cursor:
        cursor.execute(
            """
            WITH RECURSIVE tree(ancestor, code) AS (
                SELECT code, code FROM anatomical_regions
                UNION ALL
                SELECT tree.ancestor, child.code
                FROM anatomical_regions AS child
                JOIN tree ON child.parent_id = tree.code
            )
            SELECT tree.ancestor, COUNT(DISTINCT published.structure_id)
            FROM tree
            JOIN published_structures AS published ON tree.code = ANY(published.region_codes)
            GROUP BY tree.ancestor
            """
        )
        return dict(cursor.fetchall())


def structure_reference(published: PublishedStructure) -> dict[str, Any]:
    return {
        "id": published.structure_id,
        "code": published.code,
        "type": published.structure_type,
        "name": s.trilingual(published),
    }


# --- Catálogos ------------------------------------------------------------------------------


@extend_schema(tags=TAGS, summary="Sistemas anatómicos")
class SystemListView(generics.ListAPIView):
    permission_classes = PUBLIC
    pagination_class = None
    filter_backends = ()
    serializer_class = s.SystemSerializer
    queryset = AnatomicalSystem.objects.filter(is_active=True)

    def get_serializer_context(self) -> dict[str, Any]:
        return {**super().get_serializer_context(), "counts": published_counts("system_codes")}


@extend_schema(tags=TAGS, summary="Regiones anatómicas")
class RegionListView(generics.ListAPIView):
    permission_classes = PUBLIC
    pagination_class = None
    filter_backends = ()
    serializer_class = s.RegionSerializer
    queryset = AnatomicalRegion.objects.filter(is_active=True)

    def get_serializer_context(self) -> dict[str, Any]:
        return {
            **super().get_serializer_context(),
            "counts": published_counts("region_codes"),
            "totals": published_region_totals(),
        }


@extend_schema(tags=TAGS, summary="Disciplinas anatómicas")
class DisciplineListView(generics.ListAPIView):
    permission_classes = PUBLIC
    pagination_class = None
    filter_backends = ()
    serializer_class = s.DisciplineSerializer
    queryset = AnatomicalDiscipline.objects.filter(is_active=True)


@extend_schema(tags=TAGS, summary="Tipos de relación")
class RelationshipTypeListView(generics.ListAPIView):
    permission_classes = PUBLIC
    pagination_class = None
    filter_backends = ()
    serializer_class = s.RelationshipTypeSerializer
    queryset = RelationshipType.objects.all()


# --- Estructuras -------------------------------------------------------------------------------


@extend_schema(tags=TAGS, summary="Estructuras publicadas")
class StructureListView(generics.ListAPIView):
    permission_classes = PUBLIC
    serializer_class = s.StructureSummarySerializer
    queryset = PublishedStructure.objects.all()
    filterset_class = PublishedStructureFilter
    ordering_fields = ("name_es", "name_en", "code")
    ordering = ("name_es",)

    def filter_queryset(self, queryset):
        queryset = super().filter_queryset(queryset)
        # Con búsqueda y sin un orden pedido expresamente, primero lo más parecido.
        searching = "search_rank" in queryset.query.annotations
        if searching and not self.request.query_params.get("ordering"):
            queryset = queryset.order_by("-search_rank", "-search_closeness", "name_es")
        return queryset


def _neighbours(edges, attribute: str) -> list[dict[str, Any]]:
    return [
        {
            **structure_reference(getattr(edge, attribute).published),
            "hierarchy_type": edge.hierarchy_type,
        }
        for edge in edges
    ]


@extend_schema(
    tags=TAGS,
    summary="Ficha de una estructura",
    responses={200: s.StructureCardSerializer, 404: ERROR},
)
class StructureDetailView(generics.RetrieveAPIView):
    permission_classes = PUBLIC
    serializer_class = s.StructureCardSerializer
    queryset = PublishedStructure.objects.all()
    lookup_field = "structure_id"
    lookup_url_kwarg = "id"

    def get_object(self) -> dict[str, Any]:
        published = super().get_object()
        parents = PublishedHierarchyEdge.objects.filter(
            child_id=published.structure_id, parent__published__isnull=False
        ).select_related("parent__published")
        children = PublishedHierarchyEdge.objects.filter(
            parent_id=published.structure_id, child__published__isnull=False
        ).select_related("child__published")
        return {
            **published.card,
            "parents": _neighbours(parents, "parent"),
            "children": _neighbours(children, "child"),
            "academic_review": s.academic_review(published),
            "published_at": published.published_at,
        }


def _relation_view(relationship: PublishedRelationship, structure_id: UUID, kind) -> dict[str, Any]:
    data = relationship.data
    outgoing = relationship.source_id == structure_id
    if outgoing:
        code, label = kind.code, {"es": kind.label_es, "en": kind.label_en}
        related, own, other = relationship.target, data["source_landmark"], data["target_landmark"]
    else:
        code, label = kind.inverse_code, {"es": kind.inverse_label_es, "en": kind.inverse_label_en}
        related, own, other = relationship.source, data["target_landmark"], data["source_landmark"]
    if kind.is_symmetric:
        direction = RelationDirection.SYMMETRIC
    else:
        direction = RelationDirection.OUTGOING if outgoing else RelationDirection.INCOMING
    return {
        "id": relationship.relationship_id,
        "type": code,
        "canonical_type": kind.code,
        "direction": direction,
        "category": kind.category,
        "label": label,
        "related_structure": structure_reference(related.published),
        "modality": data["modality"],
        "structure_landmark": own,
        "related_landmark": other,
        "context": data["context"],
        "description": data["description"],
        "citations": data["citations"],
        "version": relationship.version,
        "is_fictitious": relationship.is_fictitious,
        "academic_review": s.academic_review(relationship),
        "_order": (kind.display_order, related.published.name_es),
    }


@extend_schema(
    tags=TAGS,
    summary="Relaciones publicadas de una estructura",
    description=(
        "Incluye las relaciones en las que la estructura es origen (tipo canónico) y destino "
        "(tipo inverso, p. ej. INNERVATED_BY). Solo aparecen si ambos extremos están publicados."
    ),
    parameters=[
        OpenApiParameter(
            "type", str, description="Tipo desde esta estructura, p. ej. INNERVATED_BY."
        ),
        OpenApiParameter("category", str, enum=RelationshipCategory.values),
        OpenApiParameter("direction", str, enum=RelationDirection.values),
    ],
)
class StructureRelationsView(generics.ListAPIView):
    permission_classes = PUBLIC
    serializer_class = s.StructureRelationSerializer
    filter_backends = ()
    queryset = PublishedRelationship.objects.none()

    def list(self, request, *args, **kwargs):
        published = get_object_or_404(PublishedStructure, structure_id=kwargs["id"])
        structure_id = published.structure_id
        kinds = {kind.code: kind for kind in RelationshipType.objects.all()}
        relationships = PublishedRelationship.objects.filter(
            Q(source_id=structure_id) | Q(target_id=structure_id),
            source__published__isnull=False,
            target__published__isnull=False,
        ).select_related("source__published", "target__published")
        items = [
            _relation_view(relationship, structure_id, kinds[relationship.relationship_type_id])
            for relationship in relationships
        ]
        filters = {key: request.query_params.get(key) for key in ("type", "category", "direction")}
        items = [
            item
            for item in items
            if all(not value or item[key] == value for key, value in filters.items())
        ]
        items.sort(key=lambda item: item.pop("_order"))
        page = self.paginate_queryset(items)
        return self.get_paginated_response(self.get_serializer(page, many=True).data)


@extend_schema(
    tags=TAGS,
    summary="Variantes anatómicas publicadas",
    parameters=[OpenApiParameter("structure", UUID, description="Solo las de esta estructura.")],
)
class VariantListView(generics.ListAPIView):
    permission_classes = PUBLIC
    serializer_class = s.VariantSerializer
    filter_backends = ()

    def get_queryset(self):
        queryset = PublishedVariant.objects.select_related("structure__published").order_by(
            "structure__published__name_es", "display_order", "variant_id"
        )
        structure = self.request.query_params.get("structure")
        if structure:
            try:
                queryset = queryset.filter(structure_id=UUID(structure))
            except ValueError:
                return queryset.none()
        return queryset

    def list(self, request, *args, **kwargs):
        page = self.paginate_queryset(self.get_queryset())
        items = []
        for variant in page:
            published = variant.structure.published
            citations = [
                citation
                for citation in published.card["citations"]
                if citation["variant_id"] == str(variant.variant_id)
            ]
            items.append(
                {
                    **variant.data,
                    "structure": structure_reference(published),
                    "citations": citations,
                }
            )
        return self.get_paginated_response(self.get_serializer(items, many=True).data)


# --- Reportes de errores --------------------------------------------------------------------


@extend_schema(
    tags=TAGS,
    summary="Reportar un error en el contenido",
    description="Cualquier usuario autenticado puede avisar de un error en contenido publicado.",
    responses={201: s.ContentReportCreateSerializer, 400: ERROR, 401: ERROR, 429: ERROR},
)
class ContentReportCreateView(generics.CreateAPIView):
    permission_classes = (IsAuthenticated, HasVerifiedEmailWhenRequired)
    throttle_classes = (ScopedRateThrottle,)
    throttle_scope = "reports"
    serializer_class = s.ContentReportCreateSerializer

    def perform_create(self, serializer) -> None:
        serializer.save(reporter=self.request.user)
