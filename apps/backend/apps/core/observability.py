"""Registros JSON y seguimiento de errores opcional para producción (ADR 0053).

Este módulo se importa desde los ajustes: no puede importar modelos ni nada que necesite
Django configurado.
"""

import json
import logging
from datetime import UTC, datetime
from typing import Any

# Campos que añade Django a algunos registros y que conviene conservar.
_EXTRA_FIELDS = ("status_code", "task_id", "task_name")
# Cabeceras que nunca salen hacia el servicio de errores.
_SENSITIVE_HEADERS = frozenset(
    {"authorization", "cookie", "set-cookie", "x-csrftoken", "x-simulated-signature"}
)
FILTERED = "[Filtrado]"


class JsonFormatter(logging.Formatter):
    """Un objeto JSON por línea: lo entiende cualquier recolector de registros."""

    def format(self, record: logging.LogRecord) -> str:
        payload: dict[str, Any] = {
            "time": datetime.fromtimestamp(record.created, UTC).isoformat(timespec="milliseconds"),
            "level": record.levelname,
            "logger": record.name,
            "message": record.getMessage(),
            "request_id": getattr(record, "request_id", "-"),
        }
        for name in _EXTRA_FIELDS:
            value = getattr(record, name, None)
            if value is not None:
                payload[name] = value
        if record.exc_info:
            payload["exception"] = self.formatException(record.exc_info)
        if record.stack_info:
            payload["stack"] = self.formatStack(record.stack_info)
        return json.dumps(payload, ensure_ascii=False, default=str)


def scrub_event(event: dict[str, Any], hint: dict[str, Any] | None = None) -> dict[str, Any]:
    """Quita los datos personales y los secretos de un evento antes de enviarlo."""
    event.pop("user", None)
    request = event.get("request")
    if isinstance(request, dict):
        request.pop("cookies", None)
        request.pop("data", None)
        request.pop("env", None)
        headers = request.get("headers")
        if isinstance(headers, dict):
            for key in list(headers):
                if key.lower() in _SENSITIVE_HEADERS:
                    headers[key] = FILTERED
        query = request.get("query_string")
        if query:
            # Los enlaces de los correos llevan tokens en la consulta.
            request["query_string"] = FILTERED
    return event


# Qué recoge el SDK (sentry-sdk 3): nada que identifique a una persona ni cuerpos, consultas,
# cookies, variables locales o datos de las tareas. Por defecto el SDK recogería todo eso; los
# datos de estudiantes se minimizan (ADR 0047).
DATA_COLLECTION: dict[str, Any] = {
    "user_info": False,
    "cookies": {"mode": "off"},
    "http_headers": {"request": {"mode": "denylist"}},
    "http_bodies": [],
    "url_query_params": {"mode": "off"},
    "database_query_data": False,
    "queues": False,
    "stack_frame_variables": False,
}


def init_error_tracking(
    *, dsn: str, environment: str, release: str, traces_sample_rate: float = 0.0
) -> None:
    """Activa el SDK de Sentry (Sentry o GlitchTip) sin datos personales.

    ``scrub_event`` vuelve a filtrar cada evento antes de enviarlo: dos capas por si una opción
    del SDK cambia en una versión futura.
    """
    import sentry_sdk
    from sentry_sdk.integrations.celery import CeleryIntegration
    from sentry_sdk.integrations.django import DjangoIntegration

    sentry_sdk.init(
        dsn=dsn,
        environment=environment,
        release=release,
        integrations=[DjangoIntegration(), CeleryIntegration()],
        data_collection=DATA_COLLECTION,
        max_request_body_size="never",
        traces_sample_rate=traces_sample_rate,
        before_send=scrub_event,
    )
