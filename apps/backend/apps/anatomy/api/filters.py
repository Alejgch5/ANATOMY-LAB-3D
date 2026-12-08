import django_filters
from django.db.models import QuerySet
from django.utils.translation import gettext_lazy as _

from ..choices import AnatomicalLayer, StructureType
from ..models import AnatomicalRegion, PublishedHierarchyEdge, PublishedStructure
from ..services.text import normalize_search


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
        for term in normalize_search(value).split():
            queryset = queryset.filter(search_text__contains=term)
        return queryset

    def filter_system(self, queryset: QuerySet, name: str, value: str) -> QuerySet:
        return queryset.filter(system_codes__contains=[value])

    def filter_region(self, queryset: QuerySet, name: str, value: str) -> QuerySet:
        return queryset.filter(region_codes__overlap=region_with_descendants(value))

    def filter_parent(self, queryset: QuerySet, name: str, value) -> QuerySet:
        children = PublishedHierarchyEdge.objects.filter(parent_id=value).values("child_id")
        return queryset.filter(structure_id__in=children)
