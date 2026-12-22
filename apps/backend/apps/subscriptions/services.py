"""Casos de uso de las suscripciones (ADR 0049).

Todo cambio de estado de una suscripción pagada llega por un evento del proveedor firmado y
verificado: el pago completado, los cambios, el fin y los cobros fallidos. Cancelar o reanudar
también se refleja al momento en el estado local.
"""

import logging
from collections.abc import Mapping
from datetime import datetime, timedelta
from typing import Any

from django.conf import settings
from django.db import IntegrityError, transaction
from django.utils import timezone
from django.utils.translation import gettext_lazy as _

from apps.core import audit
from apps.core.models import AuditAction

from .choices import (
    MANUAL_PROVIDER,
    OPEN_STATUSES,
    SIMULATED_PROVIDER,
    CheckoutStatus,
    EventType,
    SubscriptionStatus,
)
from .entitlements import current_subscription, forget_plan, plan_state
from .models import BillingCustomer, BillingEvent, CheckoutSession, Subscription
from .plans import SELF_SERVICE_PLANS
from .providers import get_provider
from .providers.base import InvalidEventError, ProviderEvent, ProviderNotConfiguredError

logger = logging.getLogger(__name__)

SIMULATED_OUTCOMES = ("paid", "declined", "canceled")


class BillingError(Exception):
    """Error de un caso de uso, con un código estable para los clientes."""

    def __init__(self, code: str, message: Any, status: int = 409):
        super().__init__(str(message))
        self.code = code
        self.message = message
        self.status = status


def _unavailable() -> BillingError:
    return BillingError(
        "billing_unavailable",
        _("Payments are not available yet: the platform has not enabled them."),
        status=503,
    )


def billing_available() -> bool:
    if not settings.BILLING_ENABLED:
        return False
    try:
        get_provider()
    except ProviderNotConfiguredError:
        return False
    return True


# --- Pago ---------------------------------------------------------------------------------------


@transaction.atomic
def start_checkout(user: Any, plan: str, now: datetime | None = None) -> CheckoutSession:
    now = now or timezone.now()
    if plan not in SELF_SERVICE_PLANS:
        raise BillingError(
            "invalid_plan",
            _("This plan is not contracted online: institutions get it by contract."),
            status=400,
        )
    if not settings.BILLING_ENABLED:
        raise _unavailable()
    try:
        provider = get_provider()
    except ProviderNotConfiguredError as error:
        raise _unavailable() from error
    if current_subscription(user, now) is not None:
        raise BillingError("already_subscribed", _("You already have a Plus subscription."))
    # Solo un pago abierto por persona: los anteriores caducan.
    CheckoutSession.objects.filter(user=user, status=CheckoutStatus.OPEN).update(
        status=CheckoutStatus.EXPIRED
    )
    session = CheckoutSession.objects.create(
        user=user,
        plan=plan,
        provider=provider.code,
        expires_at=now + timedelta(minutes=settings.BILLING_CHECKOUT_TTL_MINUTES),
    )
    web = settings.WEB_APP_URL
    result = provider.create_checkout(
        session,
        success_url=f"{web}/app/subscription?pago=ok",
        cancel_url=f"{web}/plans?pago=cancelado",
    )
    session.provider_session_id = result.provider_session_id
    session.url = result.url
    session.expires_at = result.expires_at
    session.save(update_fields=["provider_session_id", "url", "expires_at"])
    audit.record(user, AuditAction.CREATE, session, changes={"plan": plan})
    return session


def _open_subscription(user: Any) -> Subscription:
    subscription = current_subscription(user)
    if subscription is None:
        raise BillingError("no_subscription", _("You do not have a Plus subscription."))
    if subscription.provider == MANUAL_PROVIDER:
        raise BillingError(
            "manual_subscription",
            _("Your Plus plan was granted by the platform: it is not canceled from here."),
        )
    return subscription


@transaction.atomic
def set_cancel_at_period_end(user: Any, cancel: bool) -> Subscription:
    subscription = _open_subscription(user)
    try:
        get_provider(subscription.provider).set_cancel_at_period_end(subscription, cancel)
    except ProviderNotConfiguredError as error:
        raise _unavailable() from error
    subscription.cancel_at_period_end = cancel
    subscription.canceled_at = timezone.now() if cancel else None
    subscription.save(update_fields=["cancel_at_period_end", "canceled_at", "updated_at"])
    audit.record(user, AuditAction.UPDATE, subscription, changes={"cancel_at_period_end": cancel})
    forget_plan(user)
    return subscription


# --- Eventos del proveedor ---------------------------------------------------------------------


def handle_webhook(provider_code: str, body: bytes, headers: Mapping[str, str]) -> str:
    """Verifica y aplica un evento. Lanza ProviderNotConfiguredError o InvalidEventError."""
    provider = get_provider(provider_code)
    event = provider.parse_event(body, headers)
    return process_event(provider.code, event)


def _record(subscription: Subscription, changes: dict[str, Any]) -> None:
    audit.record(None, AuditAction.UPDATE, subscription, changes=changes)


def _close_stale(user: Any, now: datetime) -> None:
    """Cierra las suscripciones abiertas que ya no dan acceso (la tarea horaria aún no pasó).

    Sin esto, quien vuelve a pagar justo después de terminar su periodo chocaría con la regla
    de una sola suscripción abierta por persona y se quedaría sin Plus tras pagar.
    """
    for subscription in Subscription.objects.select_for_update().filter(
        user=user, status__in=OPEN_STATUSES
    ):
        if not subscription.grants_access(now):
            before = subscription.status
            subscription.status = SubscriptionStatus.EXPIRED
            subscription.ended_at = now
            subscription.save(update_fields=["status", "ended_at", "updated_at"])
            _record(subscription, {"status": [before, SubscriptionStatus.EXPIRED]})


def _checkout_completed(provider: str, event: ProviderEvent) -> str:
    session = (
        CheckoutSession.objects.select_for_update()
        .filter(pk=event.checkout_session or None, provider=provider)
        .first()
    )
    if session is None:
        return "unknown_checkout"
    if session.status != CheckoutStatus.OPEN:
        return "checkout_closed"
    _close_stale(session.user, max(event.occurred_at, timezone.now()))
    if event.customer:
        BillingCustomer.objects.update_or_create(
            user=session.user,
            provider=provider,
            defaults={"provider_customer_id": event.customer},
        )
    try:
        with transaction.atomic():
            subscription = Subscription.objects.create(
                user=session.user,
                plan=session.plan,
                provider=provider,
                provider_subscription_id=event.subscription,
                status=event.status or SubscriptionStatus.ACTIVE,
                current_period_end=event.current_period_end,
                cancel_at_period_end=event.cancel_at_period_end,
                last_event_at=event.occurred_at,
            )
    except IntegrityError:
        # Ya tenía otra suscripción abierta (dos pagos a la vez): no se duplica. Con un
        # proveedor real, la segunda se cancela y se reembolsa desde su panel.
        logger.warning("Pago completado con otra suscripción abierta: %s", session.pk)
        session.status = CheckoutStatus.COMPLETED
        session.completed_at = event.occurred_at
        session.save(update_fields=["status", "completed_at"])
        return "duplicate_subscription"
    session.status = CheckoutStatus.COMPLETED
    session.completed_at = event.occurred_at
    session.subscription = subscription
    session.save(update_fields=["status", "completed_at", "subscription"])
    audit.record(None, AuditAction.CREATE, subscription, changes={"status": subscription.status})
    return "applied"


def _checkout_closed(provider: str, event: ProviderEvent, status: str) -> str:
    updated = CheckoutSession.objects.filter(
        pk=event.checkout_session or None, provider=provider, status=CheckoutStatus.OPEN
    ).update(status=status, completed_at=event.occurred_at)
    return "applied" if updated else "checkout_closed"


def _subscription_changed(provider: str, event: ProviderEvent) -> str:
    subscription = (
        Subscription.objects.select_for_update()
        .filter(provider=provider, provider_subscription_id=event.subscription or None)
        .first()
    )
    if subscription is None:
        return "unknown_subscription"
    if subscription.last_event_at and event.occurred_at < subscription.last_event_at:
        return "stale"
    before = subscription.status
    if event.type == EventType.SUBSCRIPTION_CANCELED:
        subscription.status = SubscriptionStatus.CANCELED
        subscription.ended_at = event.occurred_at
    elif event.type == EventType.PAYMENT_FAILED:
        subscription.status = SubscriptionStatus.PAST_DUE
    else:
        subscription.status = event.status or subscription.status
        subscription.current_period_end = (
            event.current_period_end or subscription.current_period_end
        )
        subscription.cancel_at_period_end = event.cancel_at_period_end
    subscription.last_event_at = event.occurred_at
    try:
        with transaction.atomic():
            subscription.save()
    except IntegrityError:
        # Reactivar esta chocaría con otra suscripción abierta de la misma persona.
        logger.warning("Evento que reabriría una segunda suscripción: %s", subscription.pk)
        return "duplicate_subscription"
    _record(subscription, {"status": [before, subscription.status], "event": event.type})
    return "applied"


@transaction.atomic
def process_event(provider: str, event: ProviderEvent) -> str:
    """Aplica un evento normalizado una sola vez (los repetidos no hacen nada).

    El registro del evento se crea primero: si llegan dos entregas a la vez, la segunda espera
    a la primera en la restricción única y, al confirmarse esta, se trata como repetida.
    """
    try:
        with transaction.atomic():
            record = BillingEvent.objects.create(
                provider=provider,
                event_id=event.id,
                type=event.type,
                occurred_at=event.occurred_at,
                payload=event.as_payload(),
                result="processing",
            )
    except IntegrityError:
        return "duplicate"
    if event.type == EventType.CHECKOUT_COMPLETED:
        result = _checkout_completed(provider, event)
    elif event.type == EventType.CHECKOUT_FAILED:
        result = _checkout_closed(provider, event, CheckoutStatus.FAILED)
    elif event.type == EventType.CHECKOUT_CANCELED:
        result = _checkout_closed(provider, event, CheckoutStatus.CANCELED)
    else:
        result = _subscription_changed(provider, event)
    record.result = result
    record.save(update_fields=["result"])
    return result


# --- Página de pago simulada (solo desarrollo y pruebas) ------------------------------------------


def simulated_session(user: Any, session_id: Any) -> CheckoutSession:
    if settings.BILLING_PROVIDER != SIMULATED_PROVIDER or not settings.BILLING_SIMULATED_ALLOWED:
        raise BillingError("not_found", _("Not found."), status=404)
    session = CheckoutSession.objects.filter(
        pk=session_id, user=user, provider=SIMULATED_PROVIDER
    ).first()
    if session is None:
        raise BillingError("not_found", _("Not found."), status=404)
    return session


def complete_simulated_checkout(user: Any, session_id: Any, outcome: str) -> CheckoutSession:
    """Convierte el resultado elegido en un evento firmado y lo procesa como un webhook."""
    from .providers.simulated import SimulatedProvider

    session = simulated_session(user, session_id)
    if outcome not in SIMULATED_OUTCOMES:
        raise BillingError("invalid_outcome", _("Unknown simulated outcome."), status=400)
    if not session.is_open():
        raise BillingError("checkout_closed", _("This payment is no longer open."))
    provider = SimulatedProvider()
    body = provider.event_body(provider.checkout_event(session, outcome))
    try:
        handle_webhook(SIMULATED_PROVIDER, body, provider.sign(body))
    except (ProviderNotConfiguredError, InvalidEventError) as error:  # pragma: no cover
        raise _unavailable() from error
    forget_plan(user)
    session.refresh_from_db()
    return session


# --- Red de seguridad ---------------------------------------------------------------------------


@transaction.atomic
def expire_subscriptions(now: datetime | None = None) -> int:
    """Cierra las suscripciones que ya no dan acceso y los pagos abiertos caducados."""
    now = now or timezone.now()
    expired = 0
    for subscription in Subscription.objects.select_for_update().filter(
        status__in=OPEN_STATUSES, current_period_end__isnull=False
    ):
        if not subscription.grants_access(now):
            before = subscription.status
            subscription.status = SubscriptionStatus.EXPIRED
            subscription.ended_at = now
            subscription.save(update_fields=["status", "ended_at", "updated_at"])
            _record(subscription, {"status": [before, SubscriptionStatus.EXPIRED]})
            expired += 1
    CheckoutSession.objects.filter(status=CheckoutStatus.OPEN, expires_at__lte=now).update(
        status=CheckoutStatus.EXPIRED
    )
    return expired


def describe(user: Any) -> dict[str, Any]:
    """Mi plan, para la API."""
    from .entitlements import active_license

    state = plan_state(user)
    subscription = state.subscription
    open_subscription = (
        Subscription.objects.filter(user=user, status__in=OPEN_STATUSES).first()
        if subscription is None
        else subscription
    )
    return {
        "plan": state.plan,
        "source": state.source,
        "features": sorted(state.features),
        "subscription": open_subscription,
        "institutions": [
            {"institution": institution, "license": active_license(institution)}
            for institution in state.institutions
        ],
        "billing_available": billing_available(),
    }
