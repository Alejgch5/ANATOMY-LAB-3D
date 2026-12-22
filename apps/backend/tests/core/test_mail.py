"""Adaptador de Resend (apps.core.mail): sin red, con la API HTTP simulada."""

import io
import json
from urllib.error import HTTPError, URLError

import pytest
from django.core.exceptions import ImproperlyConfigured
from django.core.mail import EmailMessage, EmailMultiAlternatives, get_connection

from apps.core.mail import EmailDeliveryError, ResendEmailBackend

KEY = "re_clave_ficticia_de_prueba"


class FakeResponse(io.BytesIO):
    def __enter__(self):
        return self

    def __exit__(self, *args) -> None:
        self.close()


@pytest.fixture
def resend(settings, monkeypatch):
    settings.EMAIL_BACKEND = "apps.core.mail.ResendEmailBackend"
    settings.RESEND_API_KEY = KEY
    settings.DEFAULT_FROM_EMAIL = "ANATOMY LAB 3D <no-reply@anatomylab.example.com>"
    calls = []

    def urlopen(request, timeout):
        calls.append((request, timeout))
        return FakeResponse(b'{"id": "ficticio"}')

    monkeypatch.setattr("apps.core.mail.urlopen", urlopen)
    return calls


def body(request) -> dict:
    return json.loads(request.data.decode("utf-8"))


def test_sends_text_and_html_through_the_resend_api(resend) -> None:
    message = EmailMultiAlternatives(
        "Asunto de prueba",
        "Texto plano.",
        to=["estudiante@example.com"],
        cc=["copia@example.com"],
        bcc=["oculta@example.com"],
        reply_to=["soporte@anatomylab.example.com"],
        headers={"X-Entity-Ref-ID": "123", "Reply-To": "ignorada@example.com"},
    )
    message.attach_alternative("<p>HTML</p>", "text/html")

    assert message.send() == 1

    request, timeout = resend[0]
    assert request.full_url == "https://api.resend.com/emails"
    assert request.get_method() == "POST"
    assert request.get_header("Authorization") == f"Bearer {KEY}"
    assert request.get_header("Content-type") == "application/json"
    assert len(request.get_header("Idempotency-key")) == 36
    assert timeout == 10
    assert body(request) == {
        "from": "ANATOMY LAB 3D <no-reply@anatomylab.example.com>",
        "to": ["estudiante@example.com"],
        "cc": ["copia@example.com"],
        "bcc": ["oculta@example.com"],
        "reply_to": ["soporte@anatomylab.example.com"],
        "subject": "Asunto de prueba",
        "text": "Texto plano.",
        "html": "<p>HTML</p>",
        "headers": {"X-Entity-Ref-ID": "123"},
    }


def test_html_only_messages_and_messages_without_recipients(resend) -> None:
    html = EmailMessage("Solo HTML", "<b>Hola</b>", to=["a@example.com"])
    html.content_subtype = "html"
    nobody = EmailMessage("Sin destinatarios", "Texto")

    assert get_connection().send_messages([html, nobody]) == 1
    assert body(resend[0][0])["html"] == "<b>Hola</b>"
    assert len(resend) == 1


def test_a_rejected_message_raises_unless_failing_silently(settings, resend, monkeypatch) -> None:
    def rejected(request, timeout):
        raise HTTPError(
            request.full_url,
            403,
            "Forbidden",
            {},
            io.BytesIO(b'{"message": "domain not verified"}'),
        )

    monkeypatch.setattr("apps.core.mail.urlopen", rejected)
    message = EmailMessage("Asunto", "Texto", to=["a@example.com"])

    with pytest.raises(EmailDeliveryError, match=r"HTTP 403: .*domain not verified"):
        message.send()
    assert get_connection(fail_silently=True).send_messages([message]) == 0


def test_a_network_failure_raises(resend, monkeypatch) -> None:
    def unreachable(request, timeout):
        raise URLError("sin conexión")

    monkeypatch.setattr("apps.core.mail.urlopen", unreachable)

    with pytest.raises(EmailDeliveryError, match="no respondió"):
        EmailMessage("Asunto", "Texto", to=["a@example.com"]).send()


def test_attachments_are_refused(resend) -> None:
    message = EmailMessage("Asunto", "Texto", to=["a@example.com"])
    message.attach("notas.txt", "contenido", "text/plain")

    with pytest.raises(EmailDeliveryError, match="adjuntos"):
        message.send()


def test_the_key_and_an_https_url_are_required(settings) -> None:
    settings.RESEND_API_KEY = ""
    with pytest.raises(ImproperlyConfigured, match="RESEND_API_KEY"):
        ResendEmailBackend()
    settings.RESEND_API_KEY = KEY
    settings.RESEND_API_URL = "file:///etc/passwd"
    with pytest.raises(ImproperlyConfigured, match="https"):
        ResendEmailBackend()
