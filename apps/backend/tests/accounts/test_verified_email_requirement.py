"""Verificación obligatoria del correo al abrir el registro (decisión del 13-12-2026)."""

import pytest
from django.utils import timezone
from rest_framework.test import APIClient

from apps.accounts.models import User
from tests.conftest import login

pytestmark = pytest.mark.django_db

ME = "/api/v1/users/me/"
REPORTS = "/api/v1/anatomy/reports/"
PROGRESS = "/api/v1/progress/activities/tours/recorrido-inexistente/"


def session(api_client: APIClient, user: User) -> APIClient:
    access = login(api_client, user.email).json()["access"]
    client = APIClient()
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")
    return client


def report(client: APIClient):
    return client.post(
        REPORTS,
        {
            "target_type": "STRUCTURE",
            "target_id": "00000000-0000-4000-8000-000000000000",
            "category": "OTHER",
            "description": "Prueba.",
        },
        format="json",
    )


def test_not_required_in_development_and_internal_tests(api_client, student) -> None:
    client = session(api_client, student)

    assert client.get(ME).json()["email_verification_required"] is False
    # Sin la exigencia, el reporte llega a validarse (la estructura no existe).
    assert report(client).status_code == 400


def test_when_required_unverified_accounts_read_but_do_not_write(
    settings, api_client, student
) -> None:
    settings.ACCOUNTS_REQUIRE_VERIFIED_EMAIL = True
    client = session(api_client, student)

    me = client.get(ME).json()
    assert (me["email_verified"], me["email_verification_required"]) == (False, True)
    refused = report(client)
    assert refused.status_code == 403
    assert refused.json()["code"] == "email_not_verified"
    assert refused.json()["detail"] == "Confirma tu correo electrónico para usar esta función."
    assert client.put(PROGRESS, {"position": 0}, format="json").status_code == 403
    # Leer sigue permitido (aquí, 404 porque la actividad no existe).
    assert client.get(PROGRESS).status_code == 404
    assert client.get("/api/v1/progress/dashboard/").status_code == 200


def test_verified_accounts_keep_every_feature(settings, api_client, student) -> None:
    settings.ACCOUNTS_REQUIRE_VERIFIED_EMAIL = True
    student.email_verified_at = timezone.now()
    student.save(update_fields=["email_verified_at"])
    client = session(api_client, student)

    assert report(client).status_code == 400
    assert client.put(PROGRESS, {"position": 0}, format="json").status_code == 404
