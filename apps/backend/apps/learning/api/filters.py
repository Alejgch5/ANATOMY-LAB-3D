import django_filters
from django.db.models import QuerySet
from django.utils.translation import gettext_lazy as _

from apps.anatomy.api.filters import region_with_descendants
from apps.anatomy.services.text import normalize_search

from ..choices import LearningKind, LearningLevel
from ..models import PublishedLearningItem


class PublishedLearningItemFilter(django_filters.FilterSet):
    kind = django_filters.MultipleChoiceFilter(choices=LearningKind.choices)
    level = django_filters.MultipleChoiceFilter(choices=LearningLevel.choices)
    region = django_filters.CharFilter(
        method="filter_region", label=_("Region code (includes its subregions).")
    )
    structure = django_filters.UUIDFilter(
        method="filter_structure",
        label=_("Activities that use this structure (key structure or in any step)."),
    )
    search = django_filters.CharFilter(
        method="filter_search", label=_("Text in the title, summary or key structures.")
    )

    class Meta:
        model = PublishedLearningItem
        fields: list[str] = []

    def filter_region(self, queryset: QuerySet, name: str, value: str) -> QuerySet:
        return queryset.filter(region_code__in=region_with_descendants(value))

    def filter_structure(self, queryset: QuerySet, name: str, value) -> QuerySet:
        return queryset.filter(structure_ids__contains=[value])

    def filter_search(self, queryset: QuerySet, name: str, value: str) -> QuerySet:
        for term in normalize_search(value).split():
            queryset = queryset.filter(search_text__contains=term)
        return queryset
