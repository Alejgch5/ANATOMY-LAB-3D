"""Administración de la revisión académica: perfiles de revisor e historial (ADR 0032)."""

from django.contrib import admin
from django.utils.translation import gettext_lazy as _

from apps.accounts.roles import RoleCode
from apps.core.admin import (
    ADMIN_ROLES,
    EDITOR_ROLES,
    AuditedAdminMixin,
    ReadOnlyAdminMixin,
    RoleBasedAdminMixin,
)

from .models import AcademicReview, ReviewerProfile


@admin.register(ReviewerProfile)
class ReviewerProfileAdmin(AuditedAdminMixin, RoleBasedAdminMixin, admin.ModelAdmin):
    """El administrador del sistema registra la titulación que exige el ADR 0025."""

    view_roles = ADMIN_ROLES
    edit_roles = ADMIN_ROLES
    list_display = ("user", "qualification", "institution", "specialty", "active_since")
    search_fields = ("user__email", "user__first_name", "user__last_name", "qualification")
    autocomplete_fields = ("user",)


@admin.register(AcademicReview)
class AcademicReviewAdmin(ReadOnlyAdminMixin, admin.ModelAdmin):
    """Historial inmutable: nadie edita ni borra una revisión registrada."""

    view_roles = (*EDITOR_ROLES, RoleCode.ACADEMIC_REVIEWER)
    list_display = ("created_at", "entity_repr", "version", "decision", "reviewer")
    list_filter = ("decision", "entity_type", "aspects")
    search_fields = ("entity_repr", "entity_id", "reviewer__email", "observations")
    list_select_related = ("reviewer",)
    date_hierarchy = "created_at"
    fields = (
        "created_at",
        "entity_type",
        "entity_id",
        "entity_repr",
        "version",
        "reviewer",
        "decision",
        "aspect_list",
        "observations",
        "corrections",
    )
    readonly_fields = fields

    @admin.display(description=_("aspects reviewed"))
    def aspect_list(self, obj: AcademicReview) -> str:
        return ", ".join(obj.aspect_labels) or "—"
