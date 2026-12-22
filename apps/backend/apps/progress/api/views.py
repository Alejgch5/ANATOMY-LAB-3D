"""API del progreso (/api/v1/progress/): solo los datos del propio usuario autenticado."""

from django.shortcuts import get_object_or_404
from django.utils.translation import gettext_lazy as _
from drf_spectacular.utils import extend_schema
from rest_framework import generics
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.permissions import HasVerifiedEmailWhenRequired
from apps.core.exceptions import ErrorResponseSerializer
from apps.learning.choices import LearningKind
from apps.learning.models import PublishedLearningItem

from .. import services
from ..models import LearningProgress, MasteryLevel, ProgressStatus, StructureMastery
from ..services import can_follow
from ..sync import SyncEvent, apply_events
from .serializers import (
    DashboardSerializer,
    NotStarted,
    ProgressSerializer,
    StepSerializer,
    StructureProgressSerializer,
    SyncRequestSerializer,
    SyncResponseSerializer,
)

TAGS = ["progress"]
ERROR = ErrorResponseSerializer
# Leer el propio progreso basta con la sesión; guardarlo exige el correo confirmado cuando el
# registro está abierto (HasVerifiedEmailWhenRequired).
PRIVATE = (IsAuthenticated, HasVerifiedEmailWhenRequired)


class DashboardView(APIView):
    permission_classes = PRIVATE

    @extend_schema(
        tags=TAGS,
        summary="Panel de progreso",
        description=(
            "Totales por tipo de actividad, estructuras vistas, estudiadas y dominadas, "
            "actividades en curso y completadas, y recomendaciones con su motivo."
        ),
        responses={200: DashboardSerializer, 401: ERROR},
    )
    def get(self, request: Request) -> Response:
        return Response(DashboardSerializer(services.dashboard(request.user)).data)


class ActivityHistoryView(generics.ListAPIView):
    permission_classes = PRIVATE
    serializer_class = ProgressSerializer

    @extend_schema(tags=TAGS, summary="Historial de actividades del usuario")
    def get(self, request: Request, *args, **kwargs) -> Response:
        return super().get(request, *args, **kwargs)

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):  # generación del esquema OpenAPI
            return LearningProgress.objects.none()
        queryset = LearningProgress.objects.filter(user=self.request.user).select_related(
            "item__published"
        )
        if self.request.query_params.get("status") in ProgressStatus.values:
            queryset = queryset.filter(status=self.request.query_params["status"])
        return queryset


class ActivityProgressView(APIView):
    """Progreso del usuario en una actividad publicada (por tipo e identificador)."""

    permission_classes = PRIVATE
    kind: str = LearningKind.LESSON

    def _published(self, slug: str) -> PublishedLearningItem:
        return get_object_or_404(PublishedLearningItem, kind=self.kind, slug=slug)

    def _respond(self, entry, published: PublishedLearningItem) -> Response:
        return Response(ProgressSerializer(entry or NotStarted(published.item)).data)

    def _writable(self, slug: str) -> PublishedLearningItem:
        """La actividad, si la persona puede seguirla (las Plus exigen el plan; ADR 0048)."""
        published = self._published(slug)
        if not can_follow(self.request.user, published):
            raise PermissionDenied(
                _("This activity is part of the Plus plan."), code="plus_required"
            )
        return published

    @extend_schema(
        tags=TAGS,
        summary="Progreso en una actividad",
        description="Si no la ha empezado, responde con el estado NOT_STARTED.",
        responses={200: ProgressSerializer, 401: ERROR, 404: ERROR},
    )
    def get(self, request: Request, slug: str) -> Response:
        published = self._published(slug)
        entry = LearningProgress.objects.filter(user=request.user, item=published.item).first()
        return self._respond(entry, published)

    @extend_schema(
        tags=TAGS,
        summary="Registrar el paso actual",
        description="Guarda el paso en que está el usuario y lo marca como visto.",
        request=StepSerializer,
        responses={200: ProgressSerializer, 400: ERROR, 401: ERROR, 404: ERROR},
    )
    def put(self, request: Request, slug: str) -> Response:
        published = self._writable(slug)
        serializer = StepSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            entry = services.record_step(
                request.user, published, serializer.validated_data["position"]
            )
        except services.StepOutOfRangeError as exc:
            raise ValidationError({"position": [_("This step does not exist.")]}) from exc
        return self._respond(entry, published)

    @extend_schema(
        tags=TAGS,
        summary="Volver a empezar una actividad",
        description="Vuelve al primer paso; conserva cuántas veces se completó y cuándo.",
        request=None,
        responses={200: ProgressSerializer, 401: ERROR, 404: ERROR},
    )
    def delete(self, request: Request, slug: str) -> Response:
        published = self._writable(slug)
        return self._respond(services.restart(request.user, published), published)


class ActivityCompleteView(ActivityProgressView):
    # El recurso «complete» solo admite POST (el resto responde 405).
    http_method_names = ["post", "options"]

    @extend_schema(
        tags=TAGS,
        summary="Completar una actividad",
        description=(
            "Marca la actividad como completada y sus estructuras clave como estudiadas. Es "
            "idempotente hasta que se vuelva a empezar."
        ),
        request=None,
        responses={200: ProgressSerializer, 401: ERROR, 404: ERROR},
    )
    def post(self, request: Request, slug: str) -> Response:
        published = self._writable(slug)
        return self._respond(services.complete(request.user, published), published)


class StructureProgressView(generics.ListAPIView):
    permission_classes = PRIVATE
    serializer_class = StructureProgressSerializer

    @extend_schema(tags=TAGS, summary="Estructuras vistas, estudiadas y dominadas por el usuario")
    def get(self, request: Request, *args, **kwargs) -> Response:
        return super().get(request, *args, **kwargs)

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):  # generación del esquema OpenAPI
            return StructureMastery.objects.none()
        queryset = StructureMastery.objects.filter(user=self.request.user).select_related(
            "structure__published"
        )
        if self.request.query_params.get("level") in MasteryLevel.values:
            queryset = queryset.filter(level=self.request.query_params["level"])
        return queryset


class SyncView(APIView):
    permission_classes = PRIVATE

    @extend_schema(
        tags=TAGS,
        summary="Sincronizar el progreso hecho sin conexión",
        description=(
            "La app móvil envía en lotes los pasos vistos y las actividades completadas sin "
            "conexión. Es idempotente: un evento ya recibido no se aplica dos veces (ADR 0043)."
        ),
        request=SyncRequestSerializer,
        responses={200: SyncResponseSerializer, 400: ERROR, 401: ERROR, 403: ERROR},
    )
    def post(self, request: Request) -> Response:
        serializer = SyncRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        events = [
            SyncEvent(
                id=item["id"],
                type=item["type"],
                kind=item["kind"],
                slug=item["slug"],
                occurred_at=item["occurred_at"],
                version=item.get("version"),
                position=item.get("position"),
            )
            for item in serializer.validated_data["events"]
        ]
        results = apply_events(request.user, events)
        return Response(SyncResponseSerializer({"results": results}).data)
