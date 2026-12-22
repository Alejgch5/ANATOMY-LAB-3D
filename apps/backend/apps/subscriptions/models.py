"""Suscripciones, pagos y licencias institucionales (ADR 0048, 0049 y 0050).

Nunca se guardan datos de pago: el cobro ocurre en la página del proveedor y aquí solo quedan
sus referencias (identificadores del cliente, de la suscripción y de cada evento) y los estados.
"""

import uuid
from datetime import timedelta

from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import models
from django.db.models import F, Q
from django.utils import timezone
from django.utils.translation import gettext_lazy as _

from apps.core.models import TimeStampedModel

from .choices import OPEN_STATUSES, CheckoutStatus, EventType, Plan, SubscriptionStatus


class BillingCustomer(models.Model):
    """Cliente en el proveedor de pagos: solo su referencia."""

    id = models.BigAutoField(primary_key=True)
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="billing_customers",
        verbose_name=_("user"),
    )
    provider = models.CharField(_("provider"), max_length=32)
    provider_customer_id = models.CharField(_("customer reference"), max_length=120)
    created_at = models.DateTimeField(_("created at"), auto_now_add=True)

    class Meta:
        db_table = "billing_customers"
        verbose_name = _("billing customer")
        verbose_name_plural = _("billing customers")
        constraints = [
            models.UniqueConstraint(
                fields=["provider", "provider_customer_id"],
                name="billing_customers_unique_ref",
            ),
            models.UniqueConstraint(
                fields=["user", "provider"], name="billing_customers_one_per_provider"
            ),
        ]

    def __str__(self) -> str:
        return f"{self.provider}:{self.provider_customer_id}"


class Subscription(TimeStampedModel):
    """Suscripción individual (Plus): pagada con un proveedor o concedida a mano (``manual``)."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="subscriptions",
        verbose_name=_("user"),
    )
    plan = models.CharField(_("plan"), max_length=16, choices=Plan.choices, default=Plan.PLUS)
    provider = models.CharField(
        _("provider"),
        max_length=32,
        help_text=_("Payment provider, or «manual» for a subscription granted by the platform."),
    )
    provider_subscription_id = models.CharField(
        _("subscription reference"), max_length=120, blank=True
    )
    status = models.CharField(_("status"), max_length=16, choices=SubscriptionStatus.choices)
    current_period_end = models.DateTimeField(
        _("current period end"),
        null=True,
        blank=True,
        help_text=_("Empty: no end date (only for subscriptions granted by the platform)."),
    )
    cancel_at_period_end = models.BooleanField(_("cancels at period end"), default=False)
    canceled_at = models.DateTimeField(_("canceled at"), null=True, blank=True)
    ended_at = models.DateTimeField(_("ended at"), null=True, blank=True)
    # Fecha del último evento del proveedor aplicado: uno más antiguo no la hace retroceder.
    last_event_at = models.DateTimeField(_("last provider event"), null=True, blank=True)
    granted_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
        verbose_name=_("granted by"),
    )
    notes = models.CharField(_("notes"), max_length=200, blank=True)

    class Meta:
        db_table = "subscriptions"
        ordering = ["-created_at"]
        verbose_name = _("subscription")
        verbose_name_plural = _("subscriptions")
        constraints = [
            models.UniqueConstraint(
                fields=["user"],
                condition=Q(status__in=OPEN_STATUSES),
                name="subscriptions_one_open_per_user",
            ),
            models.UniqueConstraint(
                fields=["provider", "provider_subscription_id"],
                condition=~Q(provider_subscription_id=""),
                name="subscriptions_unique_provider_ref",
            ),
            # Institution se contrata por licencia (ADR 0050); individualmente solo hay Plus.
            models.CheckConstraint(condition=Q(plan=Plan.PLUS), name="subscriptions_plus_only"),
        ]

    def __str__(self) -> str:
        return f"{self.user} · {self.plan} · {self.status}"

    def access_until(self):
        """Hasta cuándo da acceso (None: sin fin). Si el último cobro falló, con gracia."""
        if self.current_period_end is None:
            return None
        if self.status == SubscriptionStatus.PAST_DUE:
            return self.current_period_end + timedelta(days=settings.BILLING_GRACE_DAYS)
        return self.current_period_end

    def grants_access(self, now=None) -> bool:
        if self.status not in OPEN_STATUSES:
            return False
        until = self.access_until()
        return until is None or (now or timezone.now()) < until


class CheckoutSession(models.Model):
    """Un pago empezado en la página del proveedor."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="checkout_sessions",
        verbose_name=_("user"),
    )
    plan = models.CharField(_("plan"), max_length=16, choices=Plan.choices)
    provider = models.CharField(_("provider"), max_length=32)
    provider_session_id = models.CharField(_("checkout reference"), max_length=120, blank=True)
    status = models.CharField(
        _("status"), max_length=16, choices=CheckoutStatus.choices, default=CheckoutStatus.OPEN
    )
    url = models.URLField(_("payment page"), max_length=500, blank=True)
    created_at = models.DateTimeField(_("created at"), auto_now_add=True)
    expires_at = models.DateTimeField(_("expires at"))
    completed_at = models.DateTimeField(_("completed at"), null=True, blank=True)
    subscription = models.ForeignKey(
        Subscription,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="checkout_sessions",
        verbose_name=_("subscription"),
    )

    class Meta:
        db_table = "checkout_sessions"
        ordering = ["-created_at"]
        verbose_name = _("checkout session")
        verbose_name_plural = _("checkout sessions")
        indexes = [models.Index(fields=["user", "status"], name="checkout_sessions_user_idx")]

    def __str__(self) -> str:
        return f"{self.provider} · {self.plan} · {self.status}"

    def is_open(self, now=None) -> bool:
        return self.status == CheckoutStatus.OPEN and (now or timezone.now()) < self.expires_at


class BillingEvent(models.Model):
    """Evento del proveedor ya procesado: un evento repetido no se aplica dos veces."""

    id = models.BigAutoField(primary_key=True)
    provider = models.CharField(_("provider"), max_length=32)
    event_id = models.CharField(_("event reference"), max_length=120)
    type = models.CharField(_("type"), max_length=32, choices=EventType.choices)
    occurred_at = models.DateTimeField(_("occurred at"))
    received_at = models.DateTimeField(_("received at"), auto_now_add=True)
    # El evento normalizado (referencias y estados; ningún dato de pago).
    payload = models.JSONField(_("normalized event"), default=dict)
    result = models.CharField(_("result"), max_length=40)

    class Meta:
        db_table = "billing_events"
        ordering = ["-received_at"]
        verbose_name = _("billing event")
        verbose_name_plural = _("billing events")
        constraints = [
            models.UniqueConstraint(fields=["provider", "event_id"], name="billing_events_unique")
        ]

    def __str__(self) -> str:
        return f"{self.provider}:{self.event_id} ({self.type})"


class InstitutionLicense(TimeStampedModel):
    """Licencia del plan Institution según el contrato con la institución (ADR 0050)."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    institution = models.ForeignKey(
        "institutions.Institution",
        on_delete=models.CASCADE,
        related_name="licenses",
        verbose_name=_("institution"),
    )
    starts_on = models.DateField(_("starts on"))
    ends_on = models.DateField(
        _("ends on"), null=True, blank=True, help_text=_("Empty: no end date.")
    )
    max_students = models.PositiveIntegerField(
        _("student seats"), null=True, blank=True, help_text=_("Empty: no limit.")
    )
    max_teachers = models.PositiveIntegerField(
        _("teacher seats"), null=True, blank=True, help_text=_("Empty: no limit.")
    )
    includes_plus = models.BooleanField(
        _("includes Plus for members"),
        default=True,
        help_text=_("Members of the institution get the Plus features while it is current."),
    )
    suspended = models.BooleanField(_("suspended"), default=False)
    reference = models.CharField(_("contract reference"), max_length=120, blank=True)
    notes = models.TextField(_("notes"), blank=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
        verbose_name=_("created by"),
    )

    class Meta:
        db_table = "institution_licenses"
        ordering = ["-starts_on"]
        verbose_name = _("institution license")
        verbose_name_plural = _("institution licenses")
        constraints = [
            models.CheckConstraint(
                condition=Q(ends_on__isnull=True) | Q(ends_on__gte=F("starts_on")),
                name="institution_licenses_valid_dates",
            )
        ]

    def __str__(self) -> str:
        return f"{self.institution} · {self.starts_on} → {self.ends_on or '∞'}"

    def clean(self) -> None:
        super().clean()
        if self.ends_on and self.starts_on and self.ends_on < self.starts_on:
            raise ValidationError({"ends_on": _("The end date cannot be before the start date.")})

    def is_current(self, today=None) -> bool:
        today = today or timezone.localdate()
        if self.suspended or self.starts_on > today:
            return False
        return self.ends_on is None or today <= self.ends_on
