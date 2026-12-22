"""Proveedor de pago SIMULADO: solo para desarrollo y pruebas (ADR 0049).

No cobra nada ni pide datos de pago. Su «página de pago» es de la web
(``/billing/simulated/<id>``) y cada resultado llega como un evento firmado con HMAC-SHA256,
igual que los de un proveedor real, que pasa por el mismo verificador y el mismo procesador.
production.py lo prohíbe.
"""

import hashlib
import hmac
import json
import time
import uuid
from collections.abc import Mapping
from datetime import datetime, timedelta

from django.conf import settings
from django.utils import timezone
from django.utils.dateparse import parse_datetime

from ..choices import SIMULATED_PROVIDER, EventType, SubscriptionStatus
from ..models import CheckoutSession, Subscription
from .base import CheckoutResult, InvalidEventError, PaymentProvider, ProviderEvent

SIGNATURE_HEADER = "X-Simulated-Signature"
TOLERANCE_SECONDS = 300


def _signature(secret: str, timestamp: int, body: bytes) -> str:
    message = f"{timestamp}.".encode() + body
    return hmac.new(secret.encode(), message, hashlib.sha256).hexdigest()


def _parse_datetime(value: object, field: str) -> datetime | None:
    if value in (None, ""):
        return None
    parsed = parse_datetime(str(value))
    if parsed is None:
        raise InvalidEventError(f"Fecha no válida en «{field}».")
    return parsed


class SimulatedProvider(PaymentProvider):
    code = SIMULATED_PROVIDER

    @property
    def secret(self) -> str:
        return settings.BILLING_SIMULATED_WEBHOOK_SECRET

    def create_checkout(
        self, session: CheckoutSession, *, success_url: str, cancel_url: str
    ) -> CheckoutResult:
        return CheckoutResult(
            provider_session_id=f"sim_cs_{session.pk.hex}",
            url=f"{settings.WEB_APP_URL}/billing/simulated/{session.pk}",
            expires_at=session.expires_at,
        )

    def set_cancel_at_period_end(self, subscription: Subscription, cancel: bool) -> None:
        # Sin servicio remoto: el estado local es la fuente de verdad del simulado.
        return None

    # --- Eventos firmados -------------------------------------------------------------------

    def sign(self, body: bytes, timestamp: int | None = None) -> dict[str, str]:
        timestamp = int(time.time()) if timestamp is None else timestamp
        return {SIGNATURE_HEADER: f"t={timestamp},v1={_signature(self.secret, timestamp, body)}"}

    def event_body(self, event: ProviderEvent) -> bytes:
        return json.dumps(event.as_payload(), sort_keys=True).encode()

    def parse_event(self, body: bytes, headers: Mapping[str, str]) -> ProviderEvent:
        header = next(
            (value for key, value in headers.items() if key.lower() == SIGNATURE_HEADER.lower()),
            "",
        )
        parts = dict(item.split("=", 1) for item in header.split(",") if "=" in item)
        try:
            timestamp = int(parts.get("t", ""))
        except ValueError as error:
            raise InvalidEventError("Falta la firma del evento.") from error
        if abs(time.time() - timestamp) > TOLERANCE_SECONDS:
            raise InvalidEventError("La firma del evento ha caducado.")
        expected = _signature(self.secret, timestamp, body)
        if not hmac.compare_digest(expected, parts.get("v1", "")):
            raise InvalidEventError("La firma del evento no es válida.")
        try:
            data = json.loads(body)
        except ValueError as error:
            raise InvalidEventError("El evento no es JSON.") from error
        if not isinstance(data, dict) or data.get("type") not in EventType.values:
            raise InvalidEventError("Tipo de evento desconocido.")
        if not data.get("id"):
            raise InvalidEventError("El evento no tiene identificador.")
        status = str(data.get("status") or "")
        if status and status not in SubscriptionStatus.values:
            raise InvalidEventError("Estado de suscripción desconocido.")
        occurred_at = _parse_datetime(data.get("occurred_at"), "occurred_at")
        if occurred_at is None:
            raise InvalidEventError("El evento no tiene fecha.")
        return ProviderEvent(
            id=str(data["id"]),
            type=data["type"],
            occurred_at=occurred_at,
            checkout_session=str(data.get("checkout_session") or ""),
            customer=str(data.get("customer") or ""),
            subscription=str(data.get("subscription") or ""),
            status=status,
            current_period_end=_parse_datetime(data.get("current_period_end"), "period end"),
            cancel_at_period_end=bool(data.get("cancel_at_period_end")),
        )

    # --- Resultados de la página de pago simulada --------------------------------------------

    def checkout_event(self, session: CheckoutSession, outcome: str) -> ProviderEvent:
        now = timezone.now()
        if outcome == "paid":
            return ProviderEvent(
                id=f"sim_evt_{uuid.uuid4().hex}",
                type=EventType.CHECKOUT_COMPLETED,
                occurred_at=now,
                checkout_session=str(session.pk),
                customer=f"sim_cus_{session.user_id.hex}",
                subscription=f"sim_sub_{uuid.uuid4().hex}",
                status=SubscriptionStatus.ACTIVE,
                current_period_end=now + timedelta(days=settings.BILLING_SIMULATED_PERIOD_DAYS),
            )
        return ProviderEvent(
            id=f"sim_evt_{uuid.uuid4().hex}",
            type=EventType.CHECKOUT_FAILED
            if outcome == "declined"
            else EventType.CHECKOUT_CANCELED,
            occurred_at=now,
            checkout_session=str(session.pk),
        )
