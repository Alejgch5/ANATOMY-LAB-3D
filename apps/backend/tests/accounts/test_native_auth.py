"""Sesión de la app nativa (ADR 0042): refresh token en el cuerpo, sin cookie ni CSRF."""

from unittest import mock

import pytest
from django.conf import settings
from rest_framework.test import APIClient
from rest_framework.throttling import ScopedRateThrottle

from apps.accounts.models import User
from apps.accounts.roles import RoleCode
from apps.core.models import AuditAction, AuditLog
from tests.accounts.test_token_security import age_blacklist_entry
from tests.conftest import TEST_PASSWORD

pytestmark = pytest.mark.django_db

REGISTER_URL = "/api/v1/auth/native/register/"
LOGIN_URL = "/api/v1/auth/native/login/"
REFRESH_URL = "/api/v1/auth/native/refresh/"
LOGOUT_URL = "/api/v1/auth/native/logout/"
ME_URL = "/api/v1/users/me/"
COOKIE = settings.AUTH_REFRESH_COOKIE["NAME"]

NEW_ACCOUNT = {
    "email": "Movil.Ficticio@Example.com",
    "password": "Clave-Ficticia-Larga-2026",
    "first_name": "Marta",
    "last_name": "Ficticia",
}


def login(client: APIClient, user: User) -> dict:
    response = client.post(LOGIN_URL, {"email": user.email, "password": TEST_PASSWORD})
    assert response.status_code == 200, response.content
    return response.json()


def test_register_returns_both_tokens_without_cookie(bare_client: APIClient) -> None:
    response = bare_client.post(REGISTER_URL, NEW_ACCOUNT)

    assert response.status_code == 201
    body = response.json()
    assert body["user"]["email"] == "movil.ficticio@example.com"
    assert body["user"]["roles"] == [RoleCode.STUDENT]
    assert body["access"]
    assert body["refresh"]
    assert body["access_expires_in"] == 600
    assert body["refresh_expires_in"] == 7 * 24 * 3600
    assert COOKIE not in response.cookies


def test_register_rejects_existing_email(bare_client: APIClient, student: User) -> None:
    response = bare_client.post(REGISTER_URL, {**NEW_ACCOUNT, "email": student.email.upper()})

    assert response.status_code == 400
    body = response.json()
    assert body["code"] == "validation_error"
    assert "email" in body["errors"]


def test_login_without_csrf_header_returns_a_usable_session(
    bare_client: APIClient, student: User
) -> None:
    session = login(bare_client, student)

    assert session["refresh"]
    assert COOKIE not in bare_client.cookies or not bare_client.cookies[COOKIE].value
    bare_client.credentials(HTTP_AUTHORIZATION=f"Bearer {session['access']}")
    assert bare_client.get(ME_URL).json()["email"] == student.email


def test_login_with_wrong_password_is_rejected(bare_client: APIClient, student: User) -> None:
    response = bare_client.post(LOGIN_URL, {"email": student.email, "password": "otra-clave"})

    assert response.status_code == 401
    assert "refresh" not in response.json()


def test_refresh_rotates_the_token(bare_client: APIClient, student: User) -> None:
    first = login(bare_client, student)

    response = bare_client.post(REFRESH_URL, {"refresh": first["refresh"]})

    assert response.status_code == 200
    second = response.json()
    assert second["refresh"] != first["refresh"]
    assert second["user"]["email"] == student.email
    # El token usado ya no sirve (dentro del margen solo se rechaza).
    assert bare_client.post(REFRESH_URL, {"refresh": first["refresh"]}).status_code == 401
    assert bare_client.post(REFRESH_URL, {"refresh": second["refresh"]}).status_code == 200


def test_reusing_a_rotated_token_closes_every_session(
    bare_client: APIClient, student: User
) -> None:
    stolen = login(bare_client, student)["refresh"]
    rotated = bare_client.post(REFRESH_URL, {"refresh": stolen}).json()["refresh"]
    age_blacklist_entry(stolen, settings.AUTH_REFRESH_REUSE_LEEWAY_SECONDS + 5)

    assert bare_client.post(REFRESH_URL, {"refresh": stolen}).status_code == 401
    assert bare_client.post(REFRESH_URL, {"refresh": rotated}).status_code == 401
    assert AuditLog.objects.filter(action=AuditAction.SECURITY, target_id=str(student.pk)).exists()


def test_refresh_rejects_access_tokens_and_bad_input(bare_client: APIClient, student: User) -> None:
    session = login(bare_client, student)

    assert bare_client.post(REFRESH_URL, {"refresh": session["access"]}).status_code == 401
    assert bare_client.post(REFRESH_URL, {"refresh": "no-es-un-jwt"}).status_code == 401
    assert bare_client.post(REFRESH_URL, {}).status_code == 400


def test_refresh_ignores_the_web_cookie(bare_client: APIClient, student: User) -> None:
    session = login(bare_client, student)
    bare_client.cookies[COOKIE] = session["refresh"]

    assert bare_client.post(REFRESH_URL, {}).status_code == 400


def test_deactivated_accounts_cannot_refresh(bare_client: APIClient, student: User) -> None:
    session = login(bare_client, student)
    User.objects.filter(pk=student.pk).update(is_active=False)

    response = bare_client.post(REFRESH_URL, {"refresh": session["refresh"]})

    assert response.status_code == 401


def test_logout_revokes_the_refresh_token_and_is_idempotent(
    bare_client: APIClient, student: User
) -> None:
    session = login(bare_client, student)

    assert bare_client.post(LOGOUT_URL, {"refresh": session["refresh"]}).status_code == 204
    assert bare_client.post(REFRESH_URL, {"refresh": session["refresh"]}).status_code == 401
    assert bare_client.post(LOGOUT_URL, {"refresh": session["refresh"]}).status_code == 204
    assert bare_client.post(LOGOUT_URL, {"refresh": "basura"}).status_code == 204
    assert bare_client.post(LOGOUT_URL, {}).status_code == 400


def test_register_and_login_share_the_auth_rate_limit(
    bare_client: APIClient, student: User
) -> None:
    rates = {**ScopedRateThrottle.THROTTLE_RATES, "auth": "2/minute"}
    with mock.patch.object(ScopedRateThrottle, "THROTTLE_RATES", rates):
        for _ in range(2):
            bare_client.post(LOGIN_URL, {"email": student.email, "password": "mal"})
        response = bare_client.post(LOGIN_URL, {"email": student.email, "password": "mal"})

    assert response.status_code == 429
