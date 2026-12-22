"""Observabilidad (ADR 0053): identificador de petición, registros JSON, errores y salud."""

import json
import logging
import socket
import sys
from datetime import UTC, datetime, timedelta
from io import StringIO

import pytest
import sentry_sdk
from django.core.management import CommandError, call_command
from rest_framework.test import APIClient

from apps.core import health
from apps.core.observability import FILTERED, JsonFormatter, init_error_tracking, scrub_event
from apps.core.request_id import REQUEST_ID_HEADER, RequestIdFilter, current_request_id
from apps.core.scheduler import HEARTBEAT_CACHE_KEY, record_heartbeat, scheduler_report
from apps.core.tasks import heartbeat

pytestmark = pytest.mark.django_db

LIVE = "/api/v1/health/live/"
SCHEDULER = "/api/v1/health/scheduler/"


# --- Identificador de petición ---------------------------------------------------------------


def test_each_response_carries_a_request_id(bare_client: APIClient) -> None:
    first = bare_client.get(LIVE)[REQUEST_ID_HEADER]
    second = bare_client.get(LIVE)[REQUEST_ID_HEADER]
    assert len(first) == 32
    assert first != second


@pytest.mark.parametrize(
    ("incoming", "kept"),
    [
        ("proxy-req-123", True),
        ("a" * 64, True),
        ("a" * 65, False),
        ("con espacio", False),
        ('inyectado"\nfalso', False),
    ],
)
def test_a_safe_incoming_request_id_is_kept(bare_client: APIClient, incoming, kept) -> None:
    response = bare_client.get(LIVE, HTTP_X_REQUEST_ID=incoming)
    assert (response[REQUEST_ID_HEADER] == incoming) is kept


def test_the_request_id_reaches_the_logs_of_the_request(bare_client, caplog, monkeypatch) -> None:
    seen: list[str] = []

    def record(*args, **kwargs):
        logging.getLogger("apps.core.health").warning("comprobación de prueba")
        seen.append(current_request_id())
        return original()

    original = health.run_health_checks
    monkeypatch.setattr("apps.core.views.run_health_checks", record)
    caplog.handler.addFilter(RequestIdFilter())

    response = bare_client.get("/api/v1/health/", HTTP_X_REQUEST_ID="peticion-de-prueba")

    assert seen == ["peticion-de-prueba"]
    assert response[REQUEST_ID_HEADER] == "peticion-de-prueba"
    assert [r.request_id for r in caplog.records if r.message == "comprobación de prueba"] == [
        "peticion-de-prueba"
    ]
    assert current_request_id() == "-"  # fuera de la petición


# --- Registros JSON ----------------------------------------------------------------------------


def make_record(message: str = "hola %s", args=("mundo",), **extra) -> logging.LogRecord:
    record = logging.LogRecord("apps.prueba", logging.ERROR, __file__, 10, message, args, None)
    for key, value in extra.items():
        setattr(record, key, value)
    return record


def test_json_logs_have_one_object_per_line() -> None:
    line = JsonFormatter().format(make_record(request_id="abc", status_code=500))
    data = json.loads(line)
    assert data["message"] == "hola mundo"
    assert data["level"] == "ERROR"
    assert data["logger"] == "apps.prueba"
    assert data["request_id"] == "abc"
    assert data["status_code"] == 500
    assert datetime.fromisoformat(data["time"]).tzinfo is not None
    assert "\n" not in line


def test_json_logs_include_the_exception() -> None:
    try:
        raise ValueError("fallo de prueba")
    except ValueError:
        record = make_record("con excepción", ())
        record.exc_info = sys.exc_info()
    data = json.loads(JsonFormatter().format(record))
    assert "ValueError: fallo de prueba" in data["exception"]
    assert data["request_id"] == "-"


# --- Seguimiento de errores ----------------------------------------------------------------------


def test_events_leave_without_personal_data_or_secrets() -> None:
    event = {
        "user": {"email": "persona.ficticia@example.com"},
        "request": {
            "cookies": {"sessionid": "x"},
            "data": {"password": "x"},
            "env": {"REMOTE_ADDR": "203.0.113.1"},
            "query_string": "token=abc",
            "headers": {"Authorization": "Bearer x", "X-CSRFToken": "y", "Accept": "json"},
        },
    }
    scrubbed = scrub_event(event)
    assert "user" not in scrubbed
    request = scrubbed["request"]
    assert {"cookies", "data", "env"}.isdisjoint(request)
    assert request["query_string"] == FILTERED
    assert request["headers"] == {
        "Authorization": FILTERED,
        "X-CSRFToken": FILTERED,
        "Accept": "json",
    }
    assert scrub_event({"message": "sin petición"}) == {"message": "sin petición"}


def test_error_tracking_is_configured_without_personal_data() -> None:
    try:
        init_error_tracking(
            dsn="https://clave-publica@errores.example.invalid/1",
            environment="pruebas",
            release="anatomy-lab-3d@0.0.0",
        )
        options = sentry_sdk.get_client().options
        collection = options["data_collection"]
        assert collection["user_info"] is False
        assert collection["http_bodies"] == []
        assert collection["cookies"]["mode"] == "off"
        assert collection["url_query_params"]["mode"] == "off"
        assert collection["stack_frame_variables"] is False
        assert collection["database_query_data"] is False
        assert collection["queues"] is False
        assert options["max_request_body_size"] == "never"
        assert options["before_send"] is scrub_event
        assert options["environment"] == "pruebas"
        assert options["traces_sample_rate"] == 0.0
    finally:
        sentry_sdk.init()  # sin DSN: desactivado de nuevo


# --- Salud por niveles ---------------------------------------------------------------------------


def test_liveness_does_not_touch_the_dependencies(bare_client, monkeypatch) -> None:
    monkeypatch.setattr("apps.core.health.check_database", lambda: pytest.fail("no debe usarse"))
    response = bare_client.get(LIVE)
    assert response.status_code == 200
    assert response.json()["status"] == "ok"
    assert response["Cache-Control"] == "no-store"


def test_the_scheduler_health_follows_the_heartbeat(bare_client, settings) -> None:
    from django.core.cache import cache

    cache.delete(HEARTBEAT_CACHE_KEY)
    missing = bare_client.get(SCHEDULER)
    assert missing.status_code == 503
    assert missing.json()["last_heartbeat"] is None

    assert heartbeat()  # la tarea que programa beat cada minuto
    fresh = bare_client.get(SCHEDULER)
    assert fresh.status_code == 200
    assert fresh.json()["status"] == "ok"
    assert fresh.json()["age_seconds"] < 5

    record_heartbeat(datetime.now(UTC) - timedelta(seconds=settings.SCHEDULER_MAX_AGE_SECONDS + 1))
    stale = bare_client.get(SCHEDULER)
    assert stale.status_code == 503
    assert stale.json()["age_seconds"] > settings.SCHEDULER_MAX_AGE_SECONDS
    report = scheduler_report()
    assert report.status == "error"


def test_the_scheduler_health_reports_a_cache_failure(bare_client, monkeypatch) -> None:
    def broken():
        raise ConnectionError("Redis no responde")

    monkeypatch.setattr("apps.core.views.scheduler_report", broken)
    response = bare_client.get(SCHEDULER)
    assert response.status_code == 503
    assert response.json()["status"] == "error"


# --- Comando de salud de la imagen ---------------------------------------------------------------


def test_the_healthcheck_command_checks_the_dependencies(monkeypatch) -> None:
    out = StringIO()
    call_command("healthcheck", stdout=out)
    assert out.getvalue().strip() == "ok"

    failing = health.HealthReport(
        database=health.CheckResult(status="error", latency_ms=1.0),
        cache=health.CheckResult(status="ok", latency_ms=1.0),
    )
    monkeypatch.setattr(
        "apps.core.management.commands.healthcheck.run_health_checks", lambda: failing
    )
    with pytest.raises(CommandError, match="database"):
        call_command("healthcheck", stdout=StringIO())


@pytest.mark.django_db(transaction=True)
def test_the_healthcheck_command_asks_the_server_over_http(live_server) -> None:
    port = int(live_server.url.rsplit(":", 1)[1])
    out = StringIO()
    call_command("healthcheck", "--http", "--port", str(port), stdout=out)
    assert out.getvalue().strip() == "ok"


def free_port() -> int:
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return sock.getsockname()[1]


def test_the_healthcheck_command_fails_without_a_server() -> None:
    with pytest.raises(CommandError, match="no responde"):
        call_command("healthcheck", "--http", "--port", str(free_port()), "--timeout", "1")
