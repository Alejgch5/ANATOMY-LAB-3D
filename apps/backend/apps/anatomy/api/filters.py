import django_filters
from django.contrib.postgres.search import TrigramSimilarity, TrigramWordSimilarity
from django.db.models import Q, QuerySet
from django.utils.translation import gettext_lazy as _

from ..choices import AnatomicalLayer, StructureType
from ..models import AnatomicalRegion, PublishedHierarchyEdge, PublishedStructure
from ..services.text import normalize_search

# Erratas: un término de al menos estas letras coincide también con palabras parecidas
# (similitud de trigramas por palabra igual o superior a pg_trgm.word_similarity_threshold,
# 0,6 por defecto). Los términos más cortos solo coinciden como texto exacto: con tan pocas
# letras, la similitud daría demasiados falsos positivos. Parámetro inicial, no medido.
FUZZY_MIN_LENGTH = 4


def region_with_descendants(code: str) -> list[str]:
    """La región y todas sus subregiones (el catálogo es pequeño: se resuelve en memoria)."""
    children: dict[str | None, list[str]] = {}
    for region_code, parent in AnatomicalRegion.objects.values_list("code", "parent_id"):
        children.setdefault(parent, []).append(region_code)
    result, pending = [], [code]
    while pending:
        current = pending.pop()
        result.append(current)
        pending.extend(children.get(current, []))
    return result


class PublishedStructureFilter(django_filters.FilterSet):
    search = django_filters.CharFilter(
        method="filter_search",
        label=_("Text in any name or synonym (accents and case are ignored)."),
    )
    type = django_filters.MultipleChoiceFilter(
        field_name="structure_type", choices=StructureType.choices
    )
    layer = django_filters.ChoiceFilter(choices=AnatomicalLayer.choices)
    system = django_filters.CharFilter(method="filter_system", label=_("System code."))
    region = django_filters.CharFilter(
        method="filter_region", label=_("Region code (includes its subregions).")
    )
    parent = django_filters.UUIDFilter(
        method="filter_parent", label=_("Direct children of this structure.")
    )
    code = django_filters.CharFilter(field_name="code", lookup_expr="iexact")

    class Meta:
        model = PublishedStructure
        fields: list[str] = []

    def filter_search(self, queryset: QuerySet, name: str, value: str) -> QuerySet:
        terms = normalize_search(value).split()
        for term in terms:
            match = Q(search_text__contains=term)
            if len(term) >= FUZZY_MIN_LENGTH:
                match |= Q(search_text__trigram_word_similar=term)
            queryset = queryset.filter(match)
        if not terms:
            return queryset
        # Relevancia (la usa StructureListView si no se pide otro orden): primero cuánto se
        # parece la consulta a alguna parte de los nombres y, a igualdad, cuánto se parece al
        # conjunto (los nombres más específicos, con menos texto de sobra, van antes).
        query = " ".join(terms)
        return queryset.annotate(
            search_rank=TrigramWordSimilarity(query, "search_text"),
            search_closeness=TrigramSimilarity("search_text", query),
        )

    def filter_system(self, queryset: QuerySet, name: str, value: str) -> QuerySet:
        return queryset.filter(system_codes__contains=[value])

    def filter_region(self, queryset: QuerySet, name: str, value: str) -> QuerySet:
        return queryset.filter(region_codes__overlap=region_with_descendants(value))

    def filter_parent(self, queryset: QuerySet, name: str, value) -> QuerySet:
        children = PublishedHierarchyEdge.objects.filter(parent_id=value).values("child_id")
        return queryset.filter(structure_id__in=children)
