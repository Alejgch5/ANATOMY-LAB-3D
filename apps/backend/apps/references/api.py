"""Bibliografía de la biblioteca (/api/v1/references/sources/): solo fuentes que cita el
contenido publicado (Fase 5)."""

from typing import Any

import django_filters
from django.db.models import Count, Q, QuerySet
from django.shortcuts import get_object_or_404
from django.utils.translation import gettext_lazy as _
from drf_spectacular.utils import extend_schema, extend_schema_field
from rest_framework import generics, serializers
from rest_framework.permissions import AllowAny

from apps.anatomy.api.serializers import BilingualTextSerializer
from apps.anatomy.models import PublishedStructure
from apps.core.exceptions import ErrorResponseSerializer
from apps.learning.choices import LearningKind
from apps.learning.models import PublishedLearningItem

from .models import BibliographicSource, SourceType

TAGS = ["references"]
ACTIVITY_TYPES = LearningKind.values


def cited_sources() -> QuerySet:
    uses = "published_citations__entity_type"
    return (
        BibliographicSource.objects.filter(published_citations__isnull=False)
        .annotate(
            structure_count=Count("published_citations", filter=Q(**{uses: "STRUCTURE"})),
            relationship_count=Count("published_citations", filter=Q(**{uses: "RELATIONSHIP"})),
            activity_count=Count(
                "published_citations", filter=Q(**{f"{uses}__in": ACTIVITY_TYPES})
            ),
        )
        .order_by("title", "year")
    )


class CitedSourceSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    type = serializers.ChoiceField(source="source_type", choices=SourceType.choices)
    citation = serializers.CharField(source="short_citation")
    title = serializers.CharField()
    authors = serializers.CharField(allow_blank=True)
    year = serializers.IntegerField(allow_null=True)
    doi = serializers.CharField(allow_blank=True)
    pmid = serializers.CharField(allow_blank=True)
    isbn = serializers.CharField(allow_blank=True)
    url = serializers.CharField(allow_blank=True)
    is_fictitious = serializers.BooleanField()
    structure_count = serializers.IntegerField()
    relationship_count = serializers.IntegerField()
    activity_count = serializers.IntegerField()


class CitingStructureSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    code = serializers.CharField()
    name = BilingualTextSerializer()


class CitingActivitySerializer(serializers.Serializer):
    kind = serializers.ChoiceField(choices=LearningKind.choices)
    slug = serializers.SlugField()
    title = BilingualTextSerializer()


class CitedBySerializer(serializers.Serializer):
    structures = CitingStructureSerializer(many=True)
    activities = CitingActivitySerializer(many=True)


class CitedSourceDetailSerializer(CitedSourceSerializer):
    cited_by = serializers.SerializerMethodField()

    @extend_schema_field(CitedBySerializer)
    def get_cited_by(self, source: BibliographicSource) -> dict[str, Any]:
        uses = source.published_citations.all()
        structure_ids = [use.entity_id for use in uses if use.entity_type == "STRUCTURE"]
        item_ids = [use.entity_id for use in uses if use.entity_type in ACTIVITY_TYPES]
        structures = PublishedStructure.objects.filter(structure_id__in=structure_ids)
        activities = PublishedLearningItem.objects.filter(item_id__in=item_ids)
        return {
            "structures": [
                {
                    "id": str(row.structure_id),
                    "code": row.code,
                    "name": {"es": row.name_es, "en": row.name_en},
                }
                for row in structures.order_by("name_es")
            ],
            "activities": [
                {"kind": row.kind, "slug": row.slug, "title": row.data["title"]}
                for row in activities.order_by("title_es")
            ],
        }


class CitedSourceFilter(django_filters.FilterSet):
    search = django_filters.CharFilter(
        method="filter_search", label=_("Text in the title or the authors.")
    )
    type = django_filters.MultipleChoiceFilter(field_name="source_type", choices=SourceType.choices)

    class Meta:
        model = BibliographicSource
        fields: list[str] = []

    def filter_search(self, queryset: QuerySet, name: str, value: str) -> QuerySet:
        for term in value.split():
            queryset = queryset.filter(Q(title__icontains=term) | Q(authors__icontains=term))
        return queryset


@extend_schema(tags=TAGS, summary="Bibliografía: fuentes citadas por el contenido publicado")
class CitedSourceListView(generics.ListAPIView):
    permission_classes = (AllowAny,)
    serializer_class = CitedSourceSerializer
    filterset_class = CitedSourceFilter

    def get_queryset(self):
        return cited_sources()


@extend_schema(
    tags=TAGS,
    summary="Fuente citada y contenido publicado que la cita",
    responses={200: CitedSourceDetailSerializer, 404: ErrorResponseSerializer},
)
class CitedSourceDetailView(generics.RetrieveAPIView):
    permission_classes = (AllowAny,)
    serializer_class = CitedSourceDetailSerializer

    def get_object(self) -> BibliographicSource:
        return get_object_or_404(
            cited_sources().prefetch_related("published_citations"), pk=self.kwargs["id"]
        )
