"""Verificación del correo y restablecimiento de la contraseña (Fase 5, ADR 0028).

Los correos van a la bandeja en memoria de Django (``mail.outbox``) y Celery se ejecuta de
forma síncrona (settings.test). ``django_capture_on_commit_callbacks`` ejecuta los envíos
que el servicio encola al confirmar la transacción.
"""

import re
from urllib.parse import unquote_plus

import pytest
from django.core import mail
from django.core.cache import cache
from django.test import override_settings
from rest_framework.test import APIClient

from apps.accounts.emails import AccountEmail
from apps.accounts.models import User
from apps.accounts.tasks import send_account_email
from apps.core.models import AuditAction, AuditLog
from tests.conftest import TEST_PASSWORD, login

pytestmark = pytest.mark.django_db

REGISTER_URL = "/api/v1/auth/register/"
VERIFY_URL = "/api/v1/auth/email/verify/"
RESEND_URL = "/api/v1/auth/email/verification/"
RESET_URL = "/api/v1/auth/password/reset/"
RESET_CONFIRM_URL = "/api/v1/auth/password/reset/confirm/"
REFRESH_URL = "/api/v1/auth/refresh/"
ME_URL = "/api/v1/users/me/"
NEW_PASSWORD = "Otra-Clave-Ficticia-2026"

NEW_ACCOUNT = {
    "email": "nueva.ficticia@example.com",
    "password": "Clave-Ficticia-Larga-2026",
    "first_name": "Nora",
    "last_name": "Ficticia",
}


def token_from(message: mail.EmailMessage, page: str) -> str:
    match = re.search(rf"http://localhost:5173{page}\?token=(\S+)", message.body)
    assert match, message.body
    return unquote_plus(match.group(1))


def guarded() -> APIClient:
    """Cliente con la cabecera anti-CSRF que exigen el login y la renovación."""
    return APIClient(headers={"X-Requested-With": "XMLHttpRequest"})


def bearer(client: APIClient, access: str) -> APIClient:
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")
    return client


# --- Verificación del correo ------------------------------------------------------------


def test_register_sends_the_verification_link(api_client, django_capture_on_commit_callbacks):
    with django_capture_on_commit_callbacks(execute=True):
        response = api_client.post(REGISTER_URL, NEW_ACCOUNT)

    assert response.status_code == 201
    assert response.json()["user"]["email_verified"] is False
    assert len(mail.outbox) == 1
    message = mail.outbox[0]
    assert message.to == ["nueva.ficticia@example.com"]
    assert message.subject == "Confirma tu correo en ANATOMY LAB 3D"
    assert "Hola, Nora:" in message.body
    assert "3 días" in message.body
    html, mimetype = message.alternatives[0]
    assert mimetype == "text/html"
    assert 'lang="es"' in html
    assert token_from(message, "/verify-email")


def test_the_email_uses_the_language_of_the_request(api_client, django_capture_on_commit_callbacks):
    with django_capture_on_commit_callbacks(execute=True):
        api_client.post(REGISTER_URL, NEW_ACCOUNT, HTTP_ACCEPT_LANGUAGE="en")

    message = mail.outbox[0]
    assert message.subject == "Confirm your email address for ANATOMY LAB 3D"
    assert "The link is valid for 3 days" in message.body


def test_the_link_verifies_the_account_once(api_client, django_capture_on_commit_callbacks):
    with django_capture_on_commit_callbacks(execute=True):
        access = api_client.post(REGISTER_URL, NEW_ACCOUNT).json()["access"]
    token = token_from(mail.outbox[0], "/verify-email")

    response = APIClient().post(VERIFY_URL, {"token": token})

    assert response.status_code == 200
    assert response.json() == {"email_verified": True}
    user = User.objects.get(email=NEW_ACCOUNT["email"])
    assert user.email_verified_at is not None
    assert bearer(api_client, access).get(ME_URL).json()["email_verified"] is True
    events = AuditLog.objects.filter(action=AuditAction.SECURITY, target_id=str(user.pk))
    assert [entry.changes["event"] for entry in events] == ["email_verified"]

    # Abrir el enlace otra vez no falla ni cambia la fecha.
    verified_at = user.email_verified_at
    assert APIClient().post(VERIFY_URL, {"token": token}).status_code == 200
    user.refresh_from_db()
    assert user.email_verified_at == verified_at


TAMPERED = [lambda token: token[:-2] + "xx", lambda token: "no-es-un-token"]


@pytest.mark.parametrize("tamper", TAMPERED)
def test_a_tampered_link_is_rejected(student, tamper):
    from apps.accounts.verification import make_verification_token

    response = APIClient().post(VERIFY_URL, {"token": tamper(make_verification_token(student))})

    assert response.status_code == 400
    assert response.json()["code"] == "validation_error"
    assert response.json()["errors"]["token"] == ["El enlace no es válido o ha caducado."]
    student.refresh_from_db()
    assert student.email_verified_at is None


@override_settings(ACCOUNT_EMAIL_VERIFICATION_MAX_AGE=-1)
def test_an_expired_link_is_rejected(student):
    from apps.accounts.verification import make_verification_token

    response = APIClient().post(VERIFY_URL, {"token": make_verification_token(student)})

    assert response.status_code == 400


def test_the_link_stops_working_if_the_email_changes(student):
    from apps.accounts.verification import make_verification_token

    token = make_verification_token(student)
    student.email = "otra.ficticia@example.com"
    student.save()

    assert APIClient().post(VERIFY_URL, {"token": token}).status_code == 400


def test_changing_the_email_removes_the_verification(student):
    from django.utils import timezone

    student.email_verified_at = timezone.now()
    student.save()
    student = User.objects.get(pk=student.pk)
    student.email = "cambiada.ficticia@example.com"
    student.save(update_fields=["email"])

    student.refresh_from_db()
    assert student.email_verified_at is None


def test_resending_needs_a_session_and_respects_the_cooldown(
    api_client, student, django_capture_on_commit_callbacks
):
    assert APIClient().post(RESEND_URL).status_code == 401

    access = login(api_client, student.email).json()["access"]
    client = bearer(APIClient(), access)
    # El registro del fixture ya encoló el primer enlace y activó la espera: se agota aquí.
    cache.clear()
    with django_capture_on_commit_callbacks(execute=True):
        first = client.post(RESEND_URL)
        second = client.post(RESEND_URL)

    assert first.status_code == second.status_code == 202
    assert first.json() == second.json()
    assert len(mail.outbox) == 1  # La segunda llega antes del intervalo mínimo: no se envía.


def test_resending_to_a_verified_account_is_refused(api_client, student):
    from django.utils import timezone

    student.email_verified_at = timezone.now()
    student.save()
    access = login(api_client, student.email).json()["access"]

    response = bearer(APIClient(), access).post(RESEND_URL)

    assert response.status_code == 409
    assert response.json() == {
        "code": "already_verified",
        "detail": "Tu dirección de correo ya está verificada.",
    }


def test_the_task_skips_inactive_and_verified_accounts(student):
    from django.utils import timezone

    student.email_verified_at = timezone.now()
    student.save()
    assert send_account_email(AccountEmail.VERIFY_EMAIL, str(student.pk), "es") is False

    student.is_active = False
    student.save()
    assert send_account_email(AccountEmail.PASSWORD_RESET, str(student.pk), "es") is False
    assert mail.outbox == []


# --- Restablecimiento de la contraseña --------------------------------------------------


def test_the_reset_request_does_not_reveal_whether_the_account_exists(
    student, superuser, django_capture_on_commit_callbacks
):
    superuser.is_active = False
    superuser.save()
    client = APIClient()
    with django_capture_on_commit_callbacks(execute=True):
        existing = client.post(RESET_URL, {"email": student.email.upper()})
        missing = client.post(RESET_URL, {"email": "nadie.ficticio@example.com"})
        inactive = client.post(RESET_URL, {"email": superuser.email})

    assert existing.status_code == missing.status_code == inactive.status_code == 202
    assert existing.json() == missing.json() == inactive.json()
    assert [message.to for message in mail.outbox] == [[student.email]]
    message = mail.outbox[0]
    assert message.subject == "Restablece tu contraseña de ANATOMY LAB 3D"
    assert "1 hora" in message.body


def test_the_reset_link_changes_the_password_and_closes_every_session(
    api_client, student, django_capture_on_commit_callbacks
):
    old_session = guarded()
    assert login(old_session, student.email).status_code == 200
    with django_capture_on_commit_callbacks(execute=True):
        APIClient().post(RESET_URL, {"email": student.email})
    token = token_from(mail.outbox[0], "/reset-password")

    response = APIClient().post(RESET_CONFIRM_URL, {"token": token, "password": NEW_PASSWORD})

    assert response.status_code == 204
    assert login(guarded(), student.email, TEST_PASSWORD).status_code == 401
    assert login(guarded(), student.email, NEW_PASSWORD).status_code == 200
    # La sesión abierta antes del cambio ya no se puede renovar.
    assert old_session.post(REFRESH_URL).status_code == 401
    student.refresh_from_db()
    assert student.email_verified_at is not None  # el enlace demuestra el acceso al correo
    events = AuditLog.objects.filter(action=AuditAction.SECURITY, target_id=str(student.pk))
    assert [entry.changes["event"] for entry in events] == ["password_reset"]
    assert events[0].changes["sessions"] >= 1
    assert "password" not in str(events[0].changes).lower().replace("password_reset", "")

    # El enlace es de un solo uso.
    again = APIClient().post(RESET_CONFIRM_URL, {"token": token, "password": "Tercera-Clave-2026"})
    assert again.status_code == 400
    assert again.json()["errors"]["token"] == ["El enlace no es válido o ha caducado."]


def test_the_new_password_must_follow_the_rules(student):
    from apps.accounts.verification import make_password_reset_token

    token = make_password_reset_token(student)

    response = APIClient().post(RESET_CONFIRM_URL, {"token": token, "password": "corta"})

    assert response.status_code == 400
    assert response.json()["errors"]["password"]
    assert login(guarded(), student.email, TEST_PASSWORD).status_code == 200


@pytest.mark.parametrize("token", ["", "sin-punto", "AAAA.0-0", "%%%.abc"])
def test_malformed_reset_tokens_are_rejected(student, token):
    response = APIClient().post(RESET_CONFIRM_URL, {"token": token, "password": NEW_PASSWORD})

    assert response.status_code == 400


@override_settings(PASSWORD_RESET_TIMEOUT=-1)
def test_an_expired_reset_link_is_rejected(student):
    from apps.accounts.verification import make_password_reset_token

    response = APIClient().post(
        RESET_CONFIRM_URL, {"token": make_password_reset_token(student), "password": NEW_PASSWORD}
    )

    assert response.status_code == 400
    assert login(guarded(), student.email, TEST_PASSWORD).status_code == 200
