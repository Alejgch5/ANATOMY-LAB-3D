"""Formato uniforme de errores de la API.

Toda respuesta de error bajo /api/ tiene la forma::

    {"code": "validation_error", "detail": "Mensaje legible.", "errors": {"email": ["..."]}}

- ``code``: identificador estable para los clientes (no se traduce).
- ``detail``: mensaje legible en el idioma solicitado con ``Accept-Language``.
- ``errors``: solo en errores de validación; mapea cada campo a sus mensajes.
  Los errores generales usan la clave ``non_field_errors``.
"""

from typing import Any

from django.core.exceptions import PermissionDenied as DjangoPermissionDenied
from django.http import Http404
from django.utils.translation import gettext_lazy as _
from rest_framework import exceptions, serializers
from rest_framework.response import Response
from rest_framework.settings import api_settings
from rest_framework.views import exception_handler

VALIDATION_ERROR_CODE = "validation_error"


class ErrorResponseSerializer(serializers.Serializer):
    """Esquema OpenAPI de las respuestas de error (solo documentación)."""

    code = serializers.CharField(help_text="Identificador estable del error.")
    detail = serializers.CharField(help_text="Mensaje legible en el idioma solicitado.")
    errors = serializers.DictField(
        child=serializers.ListField(child=serializers.CharField()),
        required=False,
        help_text="Errores de validación por campo (solo cuando code = validation_error).",
    )


def api_exception_handler(exc: Exception, context: dict[str, Any]) -> Response | None:
    """Convierte las excepciones de DRF al formato uniforme de errores."""
    # Las excepciones de Django (p. ej., get_object_or_404) se sustituyen por las de DRF
    # sin su mensaje: el de Django menciona modelos internos y no está traducido.
    if isinstance(exc, Http404):
        exc = exceptions.NotFound()
    elif isinstance(exc, DjangoPermissionDenied):
        exc = exceptions.PermissionDenied()
    response = exception_handler(exc, context)
    if response is None:
        # Error no controlado: Django lo registra y responde con handler500.
        return None

    if isinstance(exc, exceptions.ValidationError):
        response.data = {
            "code": VALIDATION_ERROR_CODE,
            "detail": str(_("The submitted data is not valid.")),
            "errors": _normalize_validation_errors(response.data),
        }
        return response

    data = response.data
    if isinstance(data, dict):
        detail = data.get("detail", "")
        # simplejwt incluye su propio código (p. ej., token_not_valid).
        code = data.get("code") or _exception_code(exc)
    else:
        detail = data
        code = _exception_code(exc)
    response.data = {"code": str(code), "detail": str(detail)}
    return response


def _exception_code(exc: Exception) -> str:
    if isinstance(exc, exceptions.APIException):
        codes = exc.get_codes()
        if isinstance(codes, str):
            return codes
        return str(exc.default_code)
    return "error"


def _normalize_validation_errors(data: Any) -> dict[str, Any]:
    if isinstance(data, dict):
        return data
    if isinstance(data, list):
        return {api_settings.NON_FIELD_ERRORS_KEY: data}
    return {api_settings.NON_FIELD_ERRORS_KEY: [data]}
