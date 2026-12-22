"""Administración de planes y suscripciones (solo SYSTEM_ADMIN; ADR 0049 y 0050).

- Licencias institucionales: se registran aquí según el contrato.
- Suscripciones: las pagadas solo se consultan (las cambia el proveedor con sus eventos); aquí se
  conceden y retiran las manuales (becas, revisión, pruebas).
- Pagos y eventos: solo lectura.
"""

from typing import Any

from django.contrib import admin
from django.core.exceptions import ValidationError
from django.utils.translation import gettext_lazy as _

from apps.core.admin import ADMIN_ROLES, AuditedAdminMixin, ReadOnlyAdminMixin, RoleBasedAdminMixin

from .choices import MANUAL_PROVIDER, SubscriptionStatus
from .models import BillingEvent, CheckoutSession, InstitutionLicense, Subscription


@admin.register(InstitutionLicense)
class InstitutionLicenseAdmin(AuditedAdminMixin, RoleBasedAdminMixin, admin.ModelAdmin):
    view_roles = ADMIN_ROLES
    edit_roles = ADMIN_ROLES
    list_display = (
        "institution",
        "starts_on",
        "ends_on",
        "max_students",
        "max_teachers",
        "includes_plus",
        "suspended",
        "current_label",
    )
    list_filter = ("includes_plus", "suspended")
    search_fields = ("institution__name", "reference")
    autocomplete_fields = ("institution",)
    fields = (
        "institution",
        "starts_on",
        "ends_on",
        "max_students",
        "max_teachers",
        "includes_plus",
        "suspended",
        "reference",
        "notes",
        "created_by",
        "created_at",
    )
    readonly_fields = ("created_by", "created_at")

    @admin.display(boolean=True, description=_("current"))
    def current_label(self, license_: InstitutionLicense) -> bool:
        return license_.is_current()

    def save_model(self, request: Any, obj: InstitutionLicense, form: Any, change: bool) -> None:
        if not change:
            obj.created_by = request.user
        super().save_model(request, obj, form, change)


@admin.register(Subscription)
class SubscriptionAdmin(AuditedAdminMixin, RoleBasedAdminMixin, admin.ModelAdmin):
    view_roles = ADMIN_ROLES
    edit_roles = ADMIN_ROLES
    list_display = ("user", "plan", "provider", "status", "current_period_end", "created_at")
    list_filter = ("provider", "status")
    search_fields = ("user__email",)
    autocomplete_fields = ("user",)
    fields = (
        "user",
        "plan",
        "provider",
        "status",
        "current_period_end",
        "cancel_at_period_end",
        "notes",
        "provider_subscription_id",
        "granted_by",
        "created_at",
    )

    def get_readonly_fields(self, request: Any, obj: Subscription | None = None) -> tuple:
        base = ("plan", "provider", "provider_subscription_id", "granted_by", "created_at")
        if obj is not None and obj.provider != MANUAL_PROVIDER:
            # Las pagadas las cambia el proveedor: aquí solo se consultan.
            return (*base, "user", "status", "current_period_end", "cancel_at_period_end", "notes")
        if obj is not None:
            return (*base, "user")
        return base

    def has_delete_permission(self, request: Any, obj: Subscription | None = None) -> bool:
        return False

    def save_model(self, request: Any, obj: Subscription, form: Any, change: bool) -> None:
        if not change:
            obj.provider = MANUAL_PROVIDER
            obj.granted_by = request.user
            obj.status = obj.status or SubscriptionStatus.ACTIVE
        if obj.provider != MANUAL_PROVIDER and change:
            raise ValidationError(_("Paid subscriptions are changed by the payment provider."))
        super().save_model(request, obj, form, change)


@admin.register(CheckoutSession)
class CheckoutSessionAdmin(ReadOnlyAdminMixin, admin.ModelAdmin):
    view_roles = ADMIN_ROLES
    list_display = ("user", "plan", "provider", "status", "created_at", "completed_at")
    list_filter = ("provider", "status")
    search_fields = ("user__email", "provider_session_id")


@admin.register(BillingEvent)
class BillingEventAdmin(ReadOnlyAdminMixin, admin.ModelAdmin):
    view_roles = ADMIN_ROLES
    list_display = ("provider", "event_id", "type", "result", "occurred_at", "received_at")
    list_filter = ("provider", "type", "result")
    search_fields = ("event_id",)
