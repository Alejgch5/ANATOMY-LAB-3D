"""API pública de aprendizaje (/api/v1/learning/): solo actividades publicadas."""

from django.shortcuts import get_object_or_404
from drf_spectacular.utils import extend_schema
from rest_framework import generics
from rest_framework.permissions import AllowAny

from apps.core.exceptions import ErrorResponseSerializer
from apps.subscriptions.entitlements import has_plus

from ..choices import LearningKind
from ..models import PublishedLearningItem
from .filters import PublishedLearningItemFilter
from .serializers import LearningItemDetailSerializer, LearningItemSummarySerializer

PUBLIC = (AllowAny,)
TAGS = ["learning"]


class PlanContextMixin:
    """Pone en el contexto si la persona tiene Plus (las actividades Plus llegan como muestra)."""

    def get_serializer_context(self):
        context = super().get_serializer_context()
        context["plus"] = has_plus(self.request.user)
        return context


class LearningItemListView(PlanContextMixin, generics.ListAPIView):
    """Lista de actividades publicadas; ``kind`` la limita a un tipo."""

    permission_classes = PUBLIC
    serializer_class = LearningItemSummarySerializer
    filterset_class = PublishedLearningItemFilter
    ordering_fields = ("title_es", "published_at", "estimated_minutes")
    ordering = ("title_es",)
    kind: str | None = None

    def get_queryset(self):
        queryset = PublishedLearningItem.objects.all()
        return queryset.filter(kind=self.kind) if self.kind else queryset


class LearningItemDetailView(PlanContextMixin, generics.RetrieveAPIView):
    permission_classes = PUBLIC
    serializer_class = LearningItemDetailSerializer
    kind: str = LearningKind.LESSON

    def get_object(self) -> PublishedLearningItem:
        return get_object_or_404(PublishedLearningItem, kind=self.kind, slug=self.kwargs["slug"])


def list_view(kind: str | None, summary: str):
    return extend_schema(tags=TAGS, summary=summary)(
        type(f"{kind or 'All'}ListView", (LearningItemListView,), {"kind": kind})
    ).as_view()


def detail_view(kind: str, summary: str):
    return extend_schema(
        tags=TAGS,
        summary=summary,
        responses={200: LearningItemDetailSerializer, 404: ErrorResponseSerializer},
    )(type(f"{kind}DetailView", (LearningItemDetailView,), {"kind": kind})).as_view()
