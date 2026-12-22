"""Datos FICTICIOS de los planes y las suscripciones para las pruebas (ADR 0048-0050)."""

from datetime import timedelta
from typing import Any

from django.utils import timezone

from apps.subscriptions.choices import MANUAL_PROVIDER, SubscriptionStatus
from apps.subscriptions.models import Subscription


def grant_plus(user: Any, *, days: int | None = None, **fields: Any) -> Subscription:
    """Plus concedido a mano (sin pago), como hace la administración del sistema."""
    end = timezone.now() + timedelta(days=days) if days is not None else None
    defaults = {
        "provider": MANUAL_PROVIDER,
        "status": SubscriptionStatus.ACTIVE,
        "current_period_end": end,
    }
    return Subscription.objects.create(user=user, **{**defaults, **fields})
