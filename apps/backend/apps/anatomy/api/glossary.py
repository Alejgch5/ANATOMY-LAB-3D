"""Glosario de la biblioteca (/api/v1/anatomy/terms/): la terminología publicada (Fase 5)."""

from typing import Any

import django_filters
from django.db.models import Count, QuerySet
from django.utils.translation import gettext_lazy as _
from drf_spectacular.utils import OpenApiParameter, extend_schema, extend_schema_field
from rest_framework import generics, serializers
from rest_framework.permissions import AllowAny
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from ..choices import NameLanguage, NameType
from ..models import PublishedTerm
from ..services.text import glossary_key
from .serializers import BilingualTextSerializer

TAGS = ["anatomy"]


class GlossaryStructureSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    code = serializers.CharField()
    name = BilingualTextSerializer()


class GlossaryTermSerializer(serializers.Serializer):
    text = serializers.CharField()
    language = serializers.ChoiceField(choices=NameLanguage.choices)
    type = serializers.ChoiceField(source="term_type", choices=NameType.choices)
    structure = serializers.SerializerMethodField()
    is_fictitious = serializers.BooleanField()

    @extend_schema_field(GlossaryStructureSerializer)
    def get_structure(self, term: PublishedTerm) -> dict[str, Any]:
        published = term.structure.published
        return {
            "id": str(term.structure_id),
            "code": published.code,
            "name": {"es": published.name_es, "en": published.name_en},
        }


class GlossaryLetterSerializer(serializers.Serializer):
    letter = serializers.CharField(help_text="Letra a-z, o «#» para lo que no empieza por letra.")
    count = serializers.IntegerField()


class PublishedTermFilter(django_filters.FilterSet):
    letter = django_filters.CharFilter(
        method="filter_letter", label=_("Initial letter (a-z) or # for the rest.")
    )
    language = django_filters.ChoiceFilter(choices=NameLanguage.choices)
    type = django_filters.MultipleChoiceFilter(field_name="term_type", choices=NameType.choices)
    search = django_filters.CharFilter(
        method="filter_search", label=_("Text in the term (accents and case are ignored).")
    )

    class Meta:
        model = PublishedTerm
        fields: list[str] = []

    def filter_letter(self, queryset: QuerySet, name: str, value: str) -> QuerySet:
        return queryset.filter(initial=value[:1].lower())

    def filter_search(self, queryset: QuerySet, name: str, value: str) -> QuerySet:
        for term in glossary_key(value).split():
            queryset = queryset.filter(normalized__contains=term)
        return queryset


@extend_schema(tags=TAGS, summary="Glosario: términos de la terminología publicada")
class GlossaryView(generics.ListAPIView):
    permission_classes = (AllowAny,)
    serializer_class = GlossaryTermSerializer
    filterset_class = PublishedTermFilter

    def get_queryset(self):
        return PublishedTerm.objects.select_related("structure__published")


class GlossaryIndexView(APIView):
    permission_classes = (AllowAny,)

    @extend_schema(
        tags=TAGS,
        summary="Índice alfabético del glosario",
        parameters=[
            OpenApiParameter("language", str, enum=NameLanguage.values, required=False),
        ],
        responses={200: GlossaryLetterSerializer(many=True)},
    )
    def get(self, request: Request) -> Response:
        queryset = PublishedTerm.objects.all()
        if request.query_params.get("language") in NameLanguage.values:
            queryset = queryset.filter(language=request.query_params["language"])
        letters = queryset.values("initial").annotate(count=Count("id")).order_by("initial")
        return Response(
            GlossaryLetterSerializer(
                [{"letter": row["initial"], "count": row["count"]} for row in letters], many=True
            ).data
        )
