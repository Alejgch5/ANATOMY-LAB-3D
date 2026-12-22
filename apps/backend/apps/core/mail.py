"""Envío de correo con Resend (decisión del responsable del proyecto del 13-12-2026).

El proveedor queda desacoplado: la aplicación solo usa la API de correo de Django
(``send_mail`` y ``EmailMultiAlternatives``) y el adaptador se elige con ``EMAIL_BACKEND``:

- producción: ``apps.core.mail.ResendEmailBackend`` (API HTTP de Resend);
- desarrollo: archivos en ``EMAIL_FILE_PATH`` (modo de prueba: no sale ningún correo);
- pruebas automáticas: memoria (``locmem``).

La clave llega por la variable de entorno ``RESEND_API_KEY`` y nunca se guarda en el
repositorio. El remitente (``DEFAULT_FROM_EMAIL``) debe ser de un dominio verificado en Resend.
API: https://resend.com/docs/api-reference/emails/send-email
"""

import json
import logging
import uuid
from collections.abc import Sequence
from typing import Any
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

from django.conf import settings
from django.core.exceptions import ImproperlyConfigured
from django.core.mail import EmailMessage
from django.core.mail.backends.base import BaseEmailBackend

logger = logging.getLogger(__name__)

RESEND_API_URL = "https://api.resend.com/emails"
# Las fija Resend a partir de los campos del mensaje.
MANAGED_HEADERS = frozenset({"from", "to", "cc", "bcc", "reply-to", "subject", "content-type"})


class EmailDeliveryError(Exception):
    """Resend rechazó el mensaje o no respondió (sin datos del destinatario ni de la clave)."""


class ResendEmailBackend(BaseEmailBackend):
    def __init__(self, fail_silently: bool = False, **kwargs: Any) -> None:
        super().__init__(fail_silently=fail_silently, **kwargs)
        self.api_key = getattr(settings, "RESEND_API_KEY", "")
        self.api_url = getattr(settings, "RESEND_API_URL", RESEND_API_URL)
        self.timeout = getattr(settings, "EMAIL_TIMEOUT", 10)
        if not self.api_key:
            raise ImproperlyConfigured("RESEND_API_KEY es obligatoria para enviar con Resend.")
        if not self.api_url.startswith("https://"):
            raise ImproperlyConfigured("RESEND_API_URL debe ser una URL https://.")

    def send_messages(self, email_messages: Sequence[EmailMessage]) -> int:
        sent = 0
        for message in email_messages:
            if not message.recipients():
                continue
            try:
                self._send(message)
            except EmailDeliveryError:
                if not self.fail_silently:
                    raise
            else:
                sent += 1
        return sent

    def _send(self, message: EmailMessage) -> None:
        request = Request(  # noqa: S310 (solo https://, comprobado en __init__)
            self.api_url,
            data=json.dumps(self.payload(message)).encode("utf-8"),
            headers={
                "Authorization": f"Bearer {self.api_key}",
                "Content-Type": "application/json",
                "User-Agent": "anatomy-lab-backend",
                # Reintentar el mismo envío no duplica el correo (Resend guarda la clave 24 h).
                "Idempotency-Key": str(uuid.uuid4()),
            },
            method="POST",
        )
        try:
            with urlopen(request, timeout=self.timeout) as response:  # noqa: S310 (ídem)
                response.read()
        except HTTPError as exc:
            # El cuerpo explica el motivo (dominio sin verificar, límite...); no incluye la clave.
            detail = exc.read().decode("utf-8", "replace")[:500]
            logger.warning("Resend rechazó un correo: HTTP %s %s", exc.code, detail)
            raise EmailDeliveryError(f"Resend respondió HTTP {exc.code}: {detail}") from exc
        except (URLError, TimeoutError) as exc:
            logger.warning("Resend no respondió: %s", exc)
            raise EmailDeliveryError(f"Resend no respondió: {exc}") from exc

    @staticmethod
    def payload(message: EmailMessage) -> dict[str, Any]:
        """Cuerpo JSON de la API de Resend para un mensaje de Django."""
        if message.attachments:
            raise EmailDeliveryError("El adaptador de Resend no envía adjuntos.")
        data: dict[str, Any] = {
            "from": message.from_email or settings.DEFAULT_FROM_EMAIL,
            "to": list(message.to),
            "subject": message.subject,
        }
        if message.cc:
            data["cc"] = list(message.cc)
        if message.bcc:
            data["bcc"] = list(message.bcc)
        if message.reply_to:
            data["reply_to"] = list(message.reply_to)
        if message.content_subtype == "html":
            data["html"] = message.body
        else:
            data["text"] = message.body
        for content, mimetype in getattr(message, "alternatives", []):
            if mimetype == "text/html":
                data["html"] = content
        headers = {
            name: value
            for name, value in message.extra_headers.items()
            if name.lower() not in MANAGED_HEADERS
        }
        if headers:
            data["headers"] = headers
        return data
