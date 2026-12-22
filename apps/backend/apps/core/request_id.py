"""Identificador de petición (``X-Request-ID``) en registros y respuestas (ADR 0053).

Acepta el identificador que envía el proxy (Nginx genera uno por petición) si es seguro; si no
llega o no es válido, crea uno. Queda en todos los registros de la petición y vuelve en la
respuesta, para relacionar el error que alguien reporta con sus registros.
"""

import contextvars
import logging
import re
import uuid
from collections.abc import Callable

from django.http import HttpRequest, HttpResponse

REQUEST_ID_HEADER = "X-Request-ID"
NO_REQUEST = "-"
# Solo caracteres seguros y una longitud acotada: el valor llega del cliente y va a los
# registros (sin saltos de línea ni comillas que permitan inyectar registros falsos).
_VALID_ID = re.compile(r"^[A-Za-z0-9._:-]{1,64}$")
_current: contextvars.ContextVar[str] = contextvars.ContextVar("request_id", default=NO_REQUEST)


def current_request_id() -> str:
    return _current.get()


def is_valid_request_id(value: str) -> bool:
    return bool(_VALID_ID.match(value))


class RequestIdMiddleware:
    def __init__(self, get_response: Callable[[HttpRequest], HttpResponse]) -> None:
        self.get_response = get_response

    def __call__(self, request: HttpRequest) -> HttpResponse:
        incoming = request.headers.get(REQUEST_ID_HEADER, "")
        request_id = incoming if is_valid_request_id(incoming) else uuid.uuid4().hex
        request.request_id = request_id  # type: ignore[attr-defined]
        token = _current.set(request_id)
        try:
            response = self.get_response(request)
        finally:
            _current.reset(token)
        response[REQUEST_ID_HEADER] = request_id
        return response


class RequestIdFilter(logging.Filter):
    """Añade ``request_id`` a cada registro (``-`` fuera de una petición)."""

    def filter(self, record: logging.LogRecord) -> bool:
        if not hasattr(record, "request_id"):
            record.request_id = _current.get()
        return True
