"""API del laboratorio de evaluación (/api/v1/assessments/; ADR 0040).

Las evaluaciones publicadas son de lectura pública; los intentos, las respuestas y las
estadísticas son del usuario autenticado y solo él los ve.
"""

from django.shortcuts import get_object_or_404
from django.utils.translation import gettext_lazy as _
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import exceptions, generics, status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.permissions import HasVerifiedEmailWhenRequired
from apps.core.exceptions import ErrorResponseSerializer
from apps.learning.access import can_follow
from apps.learning.choices import LearningKind
from apps.learning.models import PublishedLearningItem
from apps.subscriptions.entitlements import has_feature
from apps.subscriptions.plans import Feature

from .. import services
from ..choices import AssessmentScope
from ..models import Assessment, Attempt, AttemptItem
from .serializers import (
    AnswerSerializer,
    AssessmentSerializer,
    AttemptItemSerializer,
    AttemptSerializer,
    AttemptSummarySerializer,
    StartAttemptSerializer,
    StatisticsSerializer,
)

TAGS = ["assessments"]
ERROR = ErrorResponseSerializer
PUBLIC = (AllowAny,)
# Leer los propios intentos basta con la sesión; guardar respuestas exige el correo confirmado
# cuando el registro está abierto (HasVerifiedEmailWhenRequired).
PRIVATE = (IsAuthenticated, HasVerifiedEmailWhenRequired)
POSITION = OpenApiParameter("position", int, OpenApiParameter.PATH, description="0 = la primera")


class BadRequest(exceptions.APIException):
    status_code = status.HTTP_400_BAD_REQUEST
    default_code = "bad_request"


class Conflict(exceptions.APIException):
    status_code = status.HTTP_409_CONFLICT
    default_code = "conflict"


def _raise(error: services.AssessmentError) -> None:
    """Traduce un error de un caso de uso al formato de errores de la API."""
    if error.field:
        raise exceptions.ValidationError({error.field: [error.message]}) from error
    if isinstance(error, services.NotEnoughContentError):
        raise BadRequest(detail=error.message, code=error.code) from error
    raise Conflict(detail=error.message, code=error.code) from error


def published_assessments():
    # Las evaluaciones de un curso solo se empiezan desde su curso (ADR 0046).
    queryset = Assessment.objects.filter(
        is_published=True, scope=AssessmentScope.PUBLIC
    ).select_related("asset")
    if not services.fictitious_allowed():
        queryset = queryset.filter(is_fictitious=False)
    return queryset


def published_cases():
    queryset = PublishedLearningItem.objects.filter(kind=LearningKind.CASE)
    if not services.fictitious_allowed():
        queryset = queryset.filter(is_fictitious=False)
    return queryset


class AssessmentListView(generics.ListAPIView):
    permission_classes = PUBLIC
    serializer_class = AssessmentSerializer

    @extend_schema(tags=TAGS, summary="Evaluaciones publicadas")
    def get(self, request: Request, *args, **kwargs) -> Response:
        return super().get(request, *args, **kwargs)

    def get_queryset(self):
        return published_assessments()


class AssessmentDetailView(generics.RetrieveAPIView):
    permission_classes = PUBLIC
    serializer_class = AssessmentSerializer
    lookup_field = "slug"

    @extend_schema(tags=TAGS, summary="Una evaluación publicada")
    def get(self, request: Request, *args, **kwargs) -> Response:
        return super().get(request, *args, **kwargs)

    def get_queryset(self):
        return published_assessments()


class AttemptListView(generics.ListCreateAPIView):
    permission_classes = PRIVATE
    serializer_class = AttemptSummarySerializer

    @extend_schema(tags=TAGS, summary="Historial de intentos del usuario")
    def get(self, request: Request, *args, **kwargs) -> Response:
        return super().get(request, *args, **kwargs)

    @extend_schema(
        tags=TAGS,
        summary="Empezar un intento",
        description=(
            "De una evaluación publicada (``assessment``), de una práctica libre "
            "(``practice``) o de un caso clínico publicado (``case``). Las preguntas se "
            "generan (o se toman del caso) y se congelan. "
            "Responde 400 con el código not_enough_content si no hay datos suficientes."
        ),
        request=StartAttemptSerializer,
        responses={201: AttemptSerializer, 400: ERROR, 401: ERROR, 403: ERROR},
    )
    def post(self, request: Request, *args, **kwargs) -> Response:
        serializer = StartAttemptSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        try:
            if "case" in data:
                case = get_object_or_404(published_cases(), slug=data["case"])
                # Casos clínicos ampliados: solo con el plan Plus (ADR 0048).
                if not can_follow(request.user, case):
                    raise exceptions.PermissionDenied(
                        _("This clinical case is part of the Plus plan."), code="plus_required"
                    )
                attempt = services.start_case(request.user, case)
            elif "assessment" in data:
                assessment = get_object_or_404(published_assessments(), slug=data["assessment"])
                attempt = services.start(
                    request.user, services.settings_of(assessment), assessment=assessment
                )
            else:
                attempt = services.start(request.user, data["practice"])
        except services.AssessmentError as error:
            _raise(error)
        return Response(AttemptSerializer(attempt).data, status=status.HTTP_201_CREATED)

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):  # generación del esquema OpenAPI
            return Attempt.objects.none()
        return Attempt.objects.filter(user=self.request.user).select_related(
            "assessment__course_item__module__course", "asset", "case__published"
        )


class AttemptDetailView(APIView):
    permission_classes = PRIVATE

    @extend_schema(
        tags=TAGS,
        summary="Un intento con sus preguntas",
        description=(
            "La retroalimentación de cada pregunta aparece al contestarla en práctica y al "
            "terminar en examen. Un intento cuyo plazo ha vencido se cierra al consultarlo."
        ),
        responses={200: AttemptSerializer, 401: ERROR, 404: ERROR},
    )
    def get(self, request: Request, attempt_id) -> Response:
        try:
            attempt = services.get_attempt(request.user, attempt_id)
        except Attempt.DoesNotExist as exc:
            raise exceptions.NotFound from exc
        return Response(AttemptSerializer(attempt).data)


class AttemptItemOpenView(APIView):
    permission_classes = PRIVATE

    @extend_schema(
        tags=TAGS,
        summary="Mostrar una pregunta",
        description="Empieza a contar el tiempo de la estación (spotter).",
        parameters=[POSITION],
        request=None,
        responses={200: AttemptItemSerializer, 401: ERROR, 404: ERROR, 409: ERROR},
    )
    def post(self, request: Request, attempt_id, position: int) -> Response:
        try:
            item = services.open_item(request.user, attempt_id, position)
        except (Attempt.DoesNotExist, AttemptItem.DoesNotExist) as exc:
            raise exceptions.NotFound from exc
        except services.AssessmentError as error:
            _raise(error)
        return Response(AttemptItemSerializer(item).data)


class AttemptItemAnswerView(APIView):
    permission_classes = PRIVATE

    @extend_schema(
        tags=TAGS,
        summary="Contestar una pregunta",
        description=(
            "``option`` (opción múltiple), ``structure_id`` (identificación 3D) o ``text`` "
            "(spotter). En práctica la respuesta es definitiva y trae la retroalimentación; en "
            "examen puede cambiarse hasta terminar, salvo si se acabó el tiempo de la estación."
        ),
        parameters=[POSITION],
        request=AnswerSerializer,
        responses={200: AttemptItemSerializer, 400: ERROR, 401: ERROR, 404: ERROR, 409: ERROR},
    )
    def put(self, request: Request, attempt_id, position: int) -> Response:
        serializer = AnswerSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            item = services.answer_item(
                request.user, attempt_id, position, serializer.validated_data
            )
        except (Attempt.DoesNotExist, AttemptItem.DoesNotExist) as exc:
            raise exceptions.NotFound from exc
        except services.AssessmentError as error:
            _raise(error)
        return Response(AttemptItemSerializer(item).data)


class AttemptFinishView(APIView):
    permission_classes = PRIVATE

    @extend_schema(
        tags=TAGS,
        summary="Terminar un intento",
        description="Calcula la puntuación y muestra la retroalimentación. Es idempotente.",
        request=None,
        responses={200: AttemptSerializer, 401: ERROR, 404: ERROR},
    )
    def post(self, request: Request, attempt_id) -> Response:
        try:
            attempt = services.finish(request.user, attempt_id)
        except Attempt.DoesNotExist as exc:
            raise exceptions.NotFound from exc
        return Response(AttemptSerializer(attempt).data)


class StatisticsView(APIView):
    permission_classes = PRIVATE

    @extend_schema(
        tags=TAGS,
        summary="Estadísticas del usuario",
        description=(
            "Aciertos por tipo de pregunta, sistema y región, errores frecuentes, estructuras "
            "dominadas e intentos recientes. Cuentan las respuestas de práctica y las de "
            "exámenes terminados. Por sistema, por región y los errores frecuentes son del plan "
            "Plus: sin él llegan vacíos con `advanced_locked: true` (ADR 0048)."
        ),
        responses={200: StatisticsSerializer, 401: ERROR},
    )
    def get(self, request: Request) -> Response:
        advanced = has_feature(request.user, Feature.ADVANCED_STATISTICS)
        return Response(
            StatisticsSerializer(services.statistics(request.user, advanced=advanced)).data
        )
