"""Pruebas de la API de autenticación: registro, login, rotación, logout y /users/me/."""

from unittest import mock

import pytest
from django.conf import settings
from rest_framework.test import APIClient
from rest_framework.throttling import ScopedRateThrottle

from apps.accounts.cookies import SESSION_HINT_COOKIE
from apps.accounts.models import User
from apps.accounts.roles import RoleCode
from tests.conftest import TEST_PASSWORD, login

pytestmark = pytest.mark.django_db

REGISTER_URL = "/api/v1/auth/register/"
LOGIN_URL = "/api/v1/auth/login/"
REFRESH_URL = "/api/v1/auth/refresh/"
LOGOUT_URL = "/api/v1/auth/logout/"
ME_URL = "/api/v1/users/me/"
COOKIE = settings.AUTH_REFRESH_COOKIE["NAME"]

NEW_ACCOUNT = {
    "email": "Nuevo.Ficticio@Example.com",
    "password": "Clave-Ficticia-Larga-2026",
    "first_name": "Nora",
    "last_name": "Ficticia",
}


def bearer(client: APIClient, access: str) -> APIClient:
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")
    return client


# --- Registro -------------------------------------------------------------------------


def test_register_creates_student_and_starts_session(api_client: APIClient) -> None:
    response = api_client.post(REGISTER_URL, NEW_ACCOUNT)

    assert response.status_code == 201
    body = response.json()
    assert body["user"]["email"] == "nuevo.ficticio@example.com"
    assert body["user"]["roles"] == [RoleCode.STUDENT]
    assert body["access"]
    assert body["access_expires_in"] == 600
    assert "refresh" not in body  # El refresh token solo viaja en la cookie.

    cookie = response.cookies[COOKIE]
    assert cookie["httponly"]
    assert cookie["secure"]
    assert cookie["samesite"] == "Strict"
    assert cookie["path"] == "/api/v1/auth/"
    # El indicador de sesión: legible por la web, sin secreto, con la misma vida.
    hint = response.cookies[SESSION_HINT_COOKIE]
    assert hint.value == "1"
    assert not hint["httponly"]
    assert hint["path"] == "/"
    assert hint["samesite"] == "Strict"
    assert hint["max-age"] == cookie["max-age"]
    assert User.objects.get(email="nuevo.ficticio@example.com").check_password(
        NEW_ACCOUNT["password"]
    )


def test_register_rejects_existing_email_ignoring_case(
    api_client: APIClient, student: User
) -> None:
    response = api_client.post(
        REGISTER_URL, {**NEW_ACCOUNT, "email": "ESTUDIANTE.ficticia@example.com"}
    )

    assert response.status_code == 400
    body = response.json()
    assert body["code"] == "validation_error"
    assert "email" in body["errors"]


def test_register_rejects_weak_password(api_client: APIClient) -> None:
    response = api_client.post(REGISTER_URL, {**NEW_ACCOUNT, "password": "12345678"})

    assert response.status_code == 400
    assert "password" in response.json()["errors"]
    assert not User.objects.filter(email="nuevo.ficticio@example.com").exists()


def test_register_requires_all_fields(api_client: APIClient) -> None:
    response = api_client.post(REGISTER_URL, {"email": "no-valido"})

    assert response.status_code == 400
    assert set(response.json()["errors"]) == {"email", "password", "first_name", "last_name"}


def test_auth_endpoints_require_csrf_guard_header(bare_client: APIClient) -> None:
    for url in (REGISTER_URL, LOGIN_URL, REFRESH_URL, LOGOUT_URL):
        response = bare_client.post(url, {})
        assert response.status_code == 403, url
        assert response.json()["code"] == "permission_denied"


def test_auth_endpoints_reject_form_encoded_bodies(api_client: APIClient) -> None:
    # Un formulario HTML de otro sitio no puede enviar JSON: la API solo acepta JSON.
    response = api_client.post(LOGIN_URL, "email=a&password=b", content_type="text/plain")
    assert response.status_code == 415
    assert response.json()["code"] == "unsupported_media_type"


# --- Inicio de sesión ----------------------------------------------------------------------


def test_login_returns_access_token_and_sets_cookie(api_client: APIClient, student: User) -> None:
    response = login(api_client, "Estudiante.Ficticia@example.com")

    assert response.status_code == 200
    assert response.json()["user"]["id"] == str(student.id)
    assert response.cookies[COOKIE].value
    student.refresh_from_db()
    assert student.last_login is not None


def test_login_with_wrong_password_fails_without_revealing_account(
    api_client: APIClient, student: User
) -> None:
    wrong_password = login(api_client, student.email, "Incorrecta-2026!")
    unknown_email = login(api_client, "nadie.ficticio@example.com")

    for response in (wrong_password, unknown_email):
        assert response.status_code == 401
        assert response.json()["code"] == "invalid_credentials"
        assert response["WWW-Authenticate"].startswith("Bearer")
    assert wrong_password.json()["detail"] == unknown_email.json()["detail"]


def test_login_rejects_inactive_accounts(api_client: APIClient, student: User) -> None:
    student.is_active = False
    student.save()

    assert login(api_client, student.email).status_code == 401


def test_login_is_rate_limited(api_client: APIClient, student: User) -> None:
    rates = {**settings.REST_FRAMEWORK["DEFAULT_THROTTLE_RATES"], "auth": "3/minute"}
    with mock.patch.object(ScopedRateThrottle, "THROTTLE_RATES", rates):
        statuses = [login(api_client, student.email, "mala").status_code for _ in range(4)]

    assert statuses == [401, 401, 401, 429]


@pytest.mark.parametrize("num_proxies", [0, 1])
def test_login_rate_limit_cannot_be_evaded_with_a_forged_forwarded_for(
    api_client: APIClient, student: User, settings, num_proxies: int
) -> None:
    # Con el número de proxies configurado (obligatorio en producción), la IP del cliente es
    # la que añade el último proxy de confianza: la que invente el cliente no cuenta.
    settings.REST_FRAMEWORK = {**settings.REST_FRAMEWORK, "NUM_PROXIES": num_proxies}
    rates = {**settings.REST_FRAMEWORK["DEFAULT_THROTTLE_RATES"], "auth": "3/minute"}
    with mock.patch.object(ScopedRateThrottle, "THROTTLE_RATES", rates):
        statuses = [
            api_client.post(
                LOGIN_URL,
                {"email": student.email, "password": "mala"},
                HTTP_X_FORWARDED_FOR=f"203.0.113.{attempt}, 198.51.100.7",
            ).status_code
            for attempt in range(4)
        ]

    assert statuses == [401, 401, 401, 429]


def test_login_messages_follow_accept_language(api_client: APIClient, student: User) -> None:
    spanish = api_client.post(
        LOGIN_URL,
        {"email": student.email, "password": "mala"},
        headers={"Accept-Language": "es"},
    )
    english = api_client.post(
        LOGIN_URL,
        {"email": student.email, "password": "mala"},
        headers={"Accept-Language": "en"},
    )

    assert spanish.json()["detail"] == "Correo electrónico o contraseña incorrectos."
    assert english.json()["detail"] == "Invalid email or password."


# --- Rotación del refresh token ---------------------------------------------------------------


def test_refresh_rotates_token_and_blacklists_previous_one(
    api_client: APIClient, student: User
) -> None:
    first_cookie = login(api_client, student.email).cookies[COOKIE].value

    refreshed = api_client.post(REFRESH_URL)
    assert refreshed.status_code == 200
    assert refreshed.json()["access"]
    assert refreshed.json()["user"]["email"] == student.email
    second_cookie = refreshed.cookies[COOKIE].value
    assert second_cookie != first_cookie

    # Reutilizar el token anterior falla y elimina la cookie.
    attacker = APIClient(headers={"X-Requested-With": "XMLHttpRequest"})
    attacker.cookies[COOKIE] = first_cookie
    reused = attacker.post(REFRESH_URL)
    assert reused.status_code == 401
    assert reused.json()["code"] == "token_not_valid"
    assert reused.cookies[COOKIE].value == ""
    assert reused.cookies[SESSION_HINT_COOKIE].value == ""  # La web deja de intentarlo.


def test_refresh_without_cookie_returns_401(api_client: APIClient) -> None:
    response = api_client.post(REFRESH_URL)

    assert response.status_code == 401
    assert response.json()["code"] == "not_authenticated"


def test_refresh_with_tampered_cookie_returns_401(api_client: APIClient) -> None:
    api_client.cookies[COOKIE] = "no.es.un.jwt"
    response = api_client.post(REFRESH_URL)

    assert response.status_code == 401
    assert response.json()["code"] == "token_not_valid"


def test_refresh_fails_for_deactivated_account(api_client: APIClient, student: User) -> None:
    login(api_client, student.email)
    student.is_active = False
    student.save()

    response = api_client.post(REFRESH_URL)
    assert response.status_code == 401
    assert response.json()["code"] == "account_unavailable"


def test_refresh_fails_for_deleted_account(api_client: APIClient, student: User) -> None:
    login(api_client, student.email)
    student.delete()

    response = api_client.post(REFRESH_URL)
    assert response.status_code == 401


# --- Cierre de sesión -----------------------------------------------------------------------------


def test_logout_revokes_refresh_token_and_clears_cookie(
    api_client: APIClient, student: User
) -> None:
    refresh_cookie = login(api_client, student.email).cookies[COOKIE].value

    response = api_client.post(LOGOUT_URL)
    assert response.status_code == 204
    assert response.cookies[COOKIE].value == ""
    assert response.cookies[SESSION_HINT_COOKIE].value == ""

    replay = APIClient(headers={"X-Requested-With": "XMLHttpRequest"})
    replay.cookies[COOKIE] = refresh_cookie
    assert replay.post(REFRESH_URL).status_code == 401


def test_logout_without_session_is_idempotent(api_client: APIClient) -> None:
    assert api_client.post(LOGOUT_URL).status_code == 204


# --- /users/me/ -----------------------------------------------------------------------------


def test_me_returns_authenticated_user(api_client: APIClient, editor: User) -> None:
    access = login(api_client, editor.email).json()["access"]

    response = bearer(APIClient(), access).get(ME_URL)
    assert response.status_code == 200
    assert response.json() == {
        "id": str(editor.id),
        "email": editor.email,
        "email_verified": False,
        "email_verification_required": False,
        "first_name": "Eduardo",
        "last_name": "Prueba",
        "roles": [RoleCode.ANATOMY_EDITOR, RoleCode.STUDENT],
        "date_joined": response.json()["date_joined"],
    }


def test_me_requires_authentication(bare_client: APIClient) -> None:
    response = bare_client.get(ME_URL)

    assert response.status_code == 401
    assert response.json()["code"] == "not_authenticated"


def test_me_rejects_invalid_access_token(bare_client: APIClient) -> None:
    response = bearer(bare_client, "token.invalido.ficticio").get(ME_URL)

    assert response.status_code == 401
    assert response.json()["code"] == "token_not_valid"


def test_me_rejects_tokens_of_deactivated_accounts(api_client: APIClient, student: User) -> None:
    access = login(api_client, student.email).json()["access"]
    student.is_active = False
    student.save()

    assert bearer(APIClient(), access).get(ME_URL).status_code == 401


def test_password_is_hashed_with_configured_hasher(student: User) -> None:
    assert student.password != TEST_PASSWORD
    assert student.check_password(TEST_PASSWORD)
