"""Vistas transversales: estado del servicio y manejadores de error de Django."""

import logging

from django.conf import settings
from django.http import HttpRequest, HttpResponse, JsonResponse
from django.utils.translation import gettext as _
from django.views import defaults
from drf_spectacular.utils import extend_schema
from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from .health import run_health_checks
from .scheduler import SchedulerReport, scheduler_report
from .serializers import HealthSerializer, LiveSerializer, SchedulerHealthSerializer

logger = logging.getLogger(__name__)


class HealthView(APIView):
    """Estado del servicio y de sus dependencias (PostgreSQL y Redis).

    Responde 200 si todo funciona y 503 si alguna dependencia falla. Lo usan los
    healthchecks de Docker y la página de estado del frontend.
    """

    authentication_classes = ()
    permission_classes = (AllowAny,)
    throttle_classes = ()

    @extend_schema(
        operation_id="health_retrieve",
        summary="Estado del servicio",
        tags=["system"],
        auth=[],
        responses={200: HealthSerializer, 503: HealthSerializer},
    )
    def get(self, request: Request) -> Response:
        report = run_health_checks()
        http_status = (
            status.HTTP_200_OK if report.is_healthy else status.HTTP_503_SERVICE_UNAVAILABLE
        )
        response = Response(HealthSerializer(report).data, status=http_status)
        response["Cache-Control"] = "no-store"
        return response


class LiveView(APIView):
    """El proceso responde (sin comprobar dependencias): para reiniciar un contenedor colgado.

    No toca la base de datos ni Redis, así que no reinicia el backend cuando lo que falla es
    una dependencia (ADR 0053).
    """

    authentication_classes = ()
    permission_classes = (AllowAny,)
    throttle_classes = ()

    @extend_schema(
        operation_id="health_live",
        summary="El proceso responde",
        tags=["system"],
        auth=[],
        responses={200: LiveSerializer},
    )
    def get(self, request: Request) -> Response:
        response = Response({"status": "ok", "version": settings.APP_VERSION})
        response["Cache-Control"] = "no-store"
        return response


class SchedulerHealthView(APIView):
    """Último latido de las tareas periódicas: 503 si es antiguo o no hay (ADR 0053)."""

    authentication_classes = ()
    permission_classes = (AllowAny,)
    throttle_classes = ()

    @extend_schema(
        operation_id="health_scheduler",
        summary="Tareas periódicas (beat y workers)",
        tags=["system"],
        auth=[],
        responses={200: SchedulerHealthSerializer, 503: SchedulerHealthSerializer},
    )
    def get(self, request: Request) -> Response:
        try:
            report = scheduler_report()
        except Exception:
            logger.exception("Health check: no se pudo leer el latido de las tareas periódicas.")
            report = SchedulerReport(
                last_heartbeat=None,
                age_seconds=None,
                max_age_seconds=settings.SCHEDULER_MAX_AGE_SECONDS,
            )
        data = {
            "status": report.status,
            "last_heartbeat": report.last_heartbeat,
            "age_seconds": report.age_seconds,
            "max_age_seconds": report.max_age_seconds,
        }
        http_status = (
            status.HTTP_200_OK if report.is_healthy else status.HTTP_503_SERVICE_UNAVAILABLE
        )
        response = Response(SchedulerHealthSerializer(data).data, status=http_status)
        response["Cache-Control"] = "no-store"
        return response


# --- Manejadores de error de Django (fuera de DRF) --------------------------------------
# Las rutas /api/ responden siempre en JSON con el formato uniforme {code, detail}.


def _is_api_request(request: HttpRequest) -> bool:
    return request.path.startswith("/api/")


def _json_error(code: str, detail: str, http_status: int) -> JsonResponse:
    return JsonResponse({"code": code, "detail": detail}, status=http_status)


def bad_request(request: HttpRequest, exception: Exception) -> HttpResponse:
    if _is_api_request(request):
        return _json_error("bad_request", _("The request is not valid."), 400)
    return defaults.bad_request(request, exception)


def permission_denied(request: HttpRequest, exception: Exception) -> HttpResponse:
    if _is_api_request(request):
        return _json_error(
            "permission_denied", _("You do not have permission to perform this action."), 403
        )
    return defaults.permission_denied(request, exception)


def page_not_found(request: HttpRequest, exception: Exception) -> HttpResponse:
    if _is_api_request(request):
        return _json_error("not_found", _("The requested resource was not found."), 404)
    return defaults.page_not_found(request, exception)


def server_error(request: HttpRequest) -> HttpResponse:
    if _is_api_request(request):
        return _json_error("server_error", _("An unexpected error occurred."), 500)
    return defaults.server_error(request)
