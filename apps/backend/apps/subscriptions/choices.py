"""Valores de los planes y las suscripciones (ADR 0048, 0049 y 0050)."""

from django.db import models
from django.utils.translation import gettext_lazy as _


class Plan(models.TextChoices):
    FREE = "FREE", _("Free")
    PLUS = "PLUS", _("Plus")
    INSTITUTION = "INSTITUTION", _("Institution")


class SubscriptionStatus(models.TextChoices):
    """Estado normalizado, el mismo para cualquier proveedor."""

    TRIALING = "TRIALING", _("Trial")
    ACTIVE = "ACTIVE", _("Active")
    # El último cobro falló: el proveedor lo reintenta y se mantiene el acceso con gracia.
    PAST_DUE = "PAST_DUE", _("Payment failed")
    CANCELED = "CANCELED", _("Canceled")
    EXPIRED = "EXPIRED", _("Expired")


OPEN_STATUSES = (
    SubscriptionStatus.TRIALING,
    SubscriptionStatus.ACTIVE,
    SubscriptionStatus.PAST_DUE,
)


class CheckoutStatus(models.TextChoices):
    OPEN = "OPEN", _("Open")
    COMPLETED = "COMPLETED", _("Completed")
    FAILED = "FAILED", _("Payment declined")
    CANCELED = "CANCELED", _("Canceled")
    EXPIRED = "EXPIRED", _("Expired")


class PlanSource(models.TextChoices):
    """De dónde le viene a una persona su plan."""

    NONE = "NONE", _("Free plan")
    SUBSCRIPTION = "SUBSCRIPTION", _("Own subscription")
    MANUAL = "MANUAL", _("Granted by the platform")
    INSTITUTION = "INSTITUTION", _("Institution license")
    # Edición, revisión académica y administración del sistema ven lo Plus para su trabajo.
    STAFF = "STAFF", _("Platform staff")


class EventType(models.TextChoices):
    """Eventos normalizados que traduce el adaptador de cada proveedor."""

    CHECKOUT_COMPLETED = "CHECKOUT_COMPLETED", _("Checkout completed")
    CHECKOUT_FAILED = "CHECKOUT_FAILED", _("Checkout payment declined")
    CHECKOUT_CANCELED = "CHECKOUT_CANCELED", _("Checkout canceled")
    SUBSCRIPTION_UPDATED = "SUBSCRIPTION_UPDATED", _("Subscription updated")
    SUBSCRIPTION_CANCELED = "SUBSCRIPTION_CANCELED", _("Subscription ended")
    PAYMENT_FAILED = "PAYMENT_FAILED", _("Payment failed")


# Proveedor de las concesiones manuales (sin pago ni eventos).
MANUAL_PROVIDER = "manual"
SIMULATED_PROVIDER = "simulated"
