"""Vistas transversales: estado del servicio y manejadores de error de Django."""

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
from .serializers import HealthSerializer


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
