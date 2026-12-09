from django.contrib import admin
from django.http import HttpRequest
from django.utils import timezone

from apps.core.admin import AuditedAdminMixin, ReadOnlyAdminMixin, RoleBasedAdminMixin

from ..choices import ReportStatus
from ..models import AnatomicalLandmark, ContentReport, ContentVersion


@admin.register(AnatomicalLandmark)
class AnatomicalLandmarkAdmin(ReadOnlyAdminMixin, admin.ModelAdmin):
    """Solo para buscar accidentes en los selectores; se editan dentro de su estructura."""

    search_fields = ("name_es", "name_en", "name_la", "structure__code")
    list_display = ("name_es", "landmark_type", "structure")

    def has_module_permission(self, request: HttpRequest) -> bool:
        return False


@admin.register(ContentVersion)
class ContentVersionAdmin(ReadOnlyAdminMixin, admin.ModelAdmin):
    list_display = ("created_at", "entity_type", "entity_id", "version", "action", "actor")
    list_filter = ("entity_type", "action")
    search_fields = ("entity_id", "note")
    readonly_fields = (
        "entity_type",
        "entity_id",
        "version",
        "action",
        "snapshot",
        "actor",
        "note",
        "created_at",
    )


@admin.register(ContentReport)
class ContentReportAdmin(AuditedAdminMixin, RoleBasedAdminMixin, admin.ModelAdmin):
    list_display = ("created_at", "category", "structure", "relationship", "status")
    list_filter = ("status", "category")
    search_fields = ("message", "structure__code", "relationship__source__code")
    readonly_fields = (
        "reporter",
        "structure",
        "relationship",
        "category",
        "message",
        "created_at",
        "resolved_by",
        "resolved_at",
    )
    fields = (
        "category",
        "structure",
        "relationship",
        "message",
        "reporter",
        "created_at",
        "status",
        "resolution_note",
        "resolved_by",
        "resolved_at",
    )

    def has_add_permission(self, request: HttpRequest, *args) -> bool:
        return False  # Los reportes llegan por la API.

    def has_delete_permission(self, request: HttpRequest, obj=None) -> bool:
        return False

    def save_model(self, request: HttpRequest, obj: ContentReport, form, change: bool) -> None:
        closed = obj.status in (ReportStatus.RESOLVED, ReportStatus.REJECTED)
        if closed and obj.resolved_at is None:
            obj.resolved_by, obj.resolved_at = request.user, timezone.now()
        elif not closed:
            obj.resolved_by, obj.resolved_at = None, None
        super().save_model(request, obj, form, change)
