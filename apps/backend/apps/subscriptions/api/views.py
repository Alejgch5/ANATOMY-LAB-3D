"""API de planes y suscripciones (/api/v1/billing/; ADR 0048 y 0049)."""

from collections.abc import Iterator
from contextlib import contextmanager

from django.conf import settings
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import exceptions, status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from apps.accounts.permissions import HasVerifiedEmailWhenRequired
from apps.core.exceptions import ErrorResponseSerializer

from .. import services
from ..choices import SIMULATED_PROVIDER
from ..providers.base import InvalidEventError, ProviderNotConfiguredError
from ..services import BillingError
from . import serializers as s

ERROR = ErrorResponseSerializer
TAGS = ["billing"]
PRIVATE = (IsAuthenticated, HasVerifiedEmailWhenRequired)


class Conflict(exceptions.APIException):
    status_code = status.HTTP_409_CONFLICT
    default_code = "conflict"


class BadRequest(exceptions.APIException):
    status_code = status.HTTP_400_BAD_REQUEST
    default_code = "bad_request"


class Unavailable(exceptions.APIException):
    status_code = status.HTTP_503_SERVICE_UNAVAILABLE
    default_code = "billing_unavailable"


@contextmanager
def translate_errors() -> Iterator[None]:
    try:
        yield
    except BillingError as error:
        message = str(error.message)
        classes = {
            400: BadRequest,
            403: exceptions.PermissionDenied,
            404: exceptions.NotFound,
            503: Unavailable,
        }
        raise classes.get(error.status, Conflict)(detail=message, code=error.code) from error


def my_plan(request: Request) -> Response:
    return Response(s.MyPlanSerializer(services.describe(request.user)).data)


class PlansView(APIView):
    permission_classes = (AllowAny,)

    @extend_schema(
        tags=TAGS,
        summary="Planes y funciones",
        description="Catálogo público: Free, Plus e Institution. Sin precios (sección 13).",
        responses={200: s.PlansSerializer},
    )
    def get(self, request: Request) -> Response:
        available = services.billing_available()
        provider = settings.BILLING_PROVIDER if available else ""
        return Response(s.plans_payload(available, provider, provider == SIMULATED_PROVIDER))


class MyPlanView(APIView):
    permission_classes = PRIVATE

    @extend_schema(
        tags=TAGS,
        summary="Mi plan",
        description="Plan efectivo, de dónde viene, funciones y suscripción.",
        responses={200: s.MyPlanSerializer, 401: ERROR},
    )
    def get(self, request: Request) -> Response:
        return my_plan(request)


class CheckoutView(APIView):
    permission_classes = PRIVATE
    throttle_classes = (ScopedRateThrottle,)
    throttle_scope = "billing"

    @extend_schema(
        tags=TAGS,
        summary="Empezar el pago de Plus",
        description=(
            "Devuelve la página de pago del proveedor (`url`). La suscripción se activa cuando "
            "llega su evento firmado. `503 billing_unavailable` si el cobro no está activo."
        ),
        request=s.CheckoutRequestSerializer,
        responses={201: s.CheckoutSessionSerializer, 400: ERROR, 409: ERROR, 503: ERROR},
    )
    def post(self, request: Request) -> Response:
        data = s.CheckoutRequestSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        with translate_errors():
            session = services.start_checkout(request.user, data.validated_data["plan"])
        return Response(s.CheckoutSessionSerializer(session).data, status=status.HTTP_201_CREATED)


class CancelView(APIView):
    permission_classes = PRIVATE

    @extend_schema(
        tags=TAGS,
        summary="Cancelar Plus al final del periodo",
        request=None,
        responses={200: s.MyPlanSerializer, 409: ERROR},
    )
    def post(self, request: Request) -> Response:
        with translate_errors():
            services.set_cancel_at_period_end(request.user, cancel=True)
        return my_plan(request)


class ResumeView(APIView):
    permission_classes = PRIVATE

    @extend_schema(
        tags=TAGS,
        summary="Deshacer la cancelación de Plus",
        request=None,
        responses={200: s.MyPlanSerializer, 409: ERROR},
    )
    def post(self, request: Request) -> Response:
        with translate_errors():
            services.set_cancel_at_period_end(request.user, cancel=False)
        return my_plan(request)


class WebhookView(APIView):
    """Eventos del proveedor: sin sesión; los autentica su firma."""

    permission_classes = (AllowAny,)
    authentication_classes = ()

    @extend_schema(
        tags=TAGS,
        summary="Eventos del proveedor de pagos",
        description=(
            "Firmados por el proveedor (el simulado: HMAC-SHA256 con marca de tiempo en "
            "`X-Simulated-Signature`). Idempotentes: un evento repetido no hace nada."
        ),
        request=None,
        responses={200: s.WebhookResultSerializer, 400: ERROR, 404: ERROR},
    )
    def post(self, request: Request, provider: str) -> Response:
        body = request.body
        try:
            result = services.handle_webhook(provider, body, request.headers)
        except ProviderNotConfiguredError as error:
            raise exceptions.NotFound(code="not_found") from error
        except InvalidEventError as error:
            raise BadRequest(detail=str(error), code="invalid_event") from error
        return Response({"result": result})


SESSION = OpenApiParameter("session_id", str, OpenApiParameter.PATH)


class SimulatedSessionView(APIView):
    """Solo con el proveedor simulado (desarrollo y pruebas); si no, 404."""

    permission_classes = PRIVATE

    @extend_schema(
        tags=TAGS,
        summary="Pago simulado (solo desarrollo)",
        responses={200: s.CheckoutSessionSerializer, 404: ERROR},
    )
    def get(self, request: Request, session_id) -> Response:
        with translate_errors():
            session = services.simulated_session(request.user, session_id)
        return Response(s.CheckoutSessionSerializer(session).data)


class SimulatedCompleteView(APIView):
    permission_classes = PRIVATE

    @extend_schema(
        tags=TAGS,
        summary="Resultado del pago simulado (solo desarrollo)",
        description=(
            "Convierte el resultado elegido (`paid`, `declined` o `canceled`) en un evento "
            "firmado y lo procesa como cualquier evento del proveedor."
        ),
        request=s.SimulatedOutcomeSerializer,
        responses={200: s.CheckoutSessionSerializer, 400: ERROR, 404: ERROR, 409: ERROR},
    )
    def post(self, request: Request, session_id) -> Response:
        data = s.SimulatedOutcomeSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        with translate_errors():
            session = services.complete_simulated_checkout(
                request.user, session_id, data.validated_data["outcome"]
            )
        return Response(s.CheckoutSessionSerializer(session).data)
