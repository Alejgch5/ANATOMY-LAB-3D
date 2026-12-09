from unittest import mock

import pytest
from rest_framework.test import APIClient

from apps.core import health

pytestmark = pytest.mark.django_db
HEALTH_URL = "/api/v1/health/"


def test_health_reports_ok_with_real_postgres_and_redis(bare_client: APIClient) -> None:
    response = bare_client.get(HEALTH_URL)

    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert body["service"] == "anatomy-lab-3d-api"
    assert body["version"] == "0.4.0"
    assert body["checks"]["database"]["status"] == "ok"
    assert body["checks"]["cache"]["status"] == "ok"
    assert body["checks"]["database"]["latency_ms"] >= 0
    assert response["Cache-Control"] == "no-store"


def test_health_returns_503_when_database_fails(bare_client: APIClient) -> None:
    with mock.patch.object(health.connection, "cursor", side_effect=OSError("db down")):
        response = bare_client.get(HEALTH_URL)

    assert response.status_code == 503
    body = response.json()
    assert body["status"] == "error"
    assert body["checks"]["database"]["status"] == "error"
    assert "db down" not in response.content.decode()  # No se filtran detalles internos.


def test_health_returns_503_when_cache_fails(bare_client: APIClient) -> None:
    with mock.patch.object(health.cache, "set", side_effect=ConnectionError("redis down")):
        response = bare_client.get(HEALTH_URL)

    assert response.status_code == 503
    assert response.json()["checks"]["cache"]["status"] == "error"


def test_health_detects_inconsistent_cache_values(bare_client: APIClient) -> None:
    with mock.patch.object(health.cache, "get", return_value=None):
        response = bare_client.get(HEALTH_URL)

    assert response.status_code == 503


def test_health_ignores_invalid_credentials(bare_client: APIClient) -> None:
    bare_client.credentials(HTTP_AUTHORIZATION="Bearer invalido")
    assert bare_client.get(HEALTH_URL).status_code == 200
