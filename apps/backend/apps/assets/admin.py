from typing import Any

from django.contrib import admin, messages
from django.http import HttpRequest
from django.utils.translation import gettext as _
from django.utils.translation import gettext_lazy

from apps.accounts.roles import RoleCode
from apps.core.admin import (
    URL_FIELD_OVERRIDES,
    ActionError,
    AuditedAdminMixin,
    ObjectAction,
    ObjectActionsAdminMixin,
    RoleBasedAdminMixin,
    has_any_role,
)

from . import services
from .choices import AssetStatus, MappingStatus, ProvenanceStatus
from .models import AnatomicalAsset, AssetFile, AssetStructureMapping, ProvenanceRecord


def _run(callable_, *args: Any) -> Any:
    try:
        return callable_(*args)
    except services.AssetError as exc:
        raise ActionError(exc.messages) from exc


@admin.register(ProvenanceRecord)
class ProvenanceRecordAdmin(
    ObjectActionsAdminMixin, AuditedAdminMixin, RoleBasedAdminMixin, admin.ModelAdmin
):
    list_display = (
        "code",
        "material",
        "material_type",
        "license_name",
        "commercial_use",
        "share_alike",
        "redistribution",
        "status",
    )
    list_filter = (
        "status",
        "material_type",
        "commercial_use",
        "share_alike",
        "redistribution",
        "is_fictitious",
    )
    search_fields = ("code", "material", "author", "license_name")
    formfield_overrides = URL_FIELD_OVERRIDES
    readonly_fields = (
        "code",
        "status",
        "status_reason",
        "approved_by",
        "approved_at",
        "created_by",
        "created_at",
        "updated_at",
    )
    fieldsets = (
        (None, {"fields": ("code", "material", "material_type", "status", "status_reason")}),
        (
            gettext_lazy("1-4. Author, source, license and restrictions"),
            {
                "fields": (
                    "author",
                    "source_url",
                    "license_name",
                    "license_version",
                    "license_url",
                    "restrictions",
                )
            },
        ),
        (
            gettext_lazy("5-9. Attribution, modifications, use and version"),
            {
                "fields": (
                    "attribution_text",
                    "modifications",
                    "commercial_use",
                    "share_alike",
                    "redistribution",
                    "material_version",
                    "retrieved_at",
                    "checksum_sha256",
                )
            },
        ),
        (
            gettext_lazy("10. Approval"),
            {
                "fields": (
                    "approved_by",
                    "approved_at",
                    "legal_review_notes",
                    "notes",
                    "is_fictitious",
                )
            },
        ),
    )
    delete_roles = (RoleCode.SYSTEM_ADMIN,)

    def has_change_permission(self, request: HttpRequest, obj: Any = None) -> bool:
        editable = obj is None or obj.status == ProvenanceStatus.EVALUATING
        return super().has_change_permission(request, obj) and editable

    def has_delete_permission(self, request: HttpRequest, obj: Any = None) -> bool:
        return False  # El registro es histórico: se rechaza o se retira.

    def get_object_actions(self, request: HttpRequest, obj: ProvenanceRecord) -> list[ObjectAction]:
        if not has_any_role(request.user, (RoleCode.SYSTEM_ADMIN,)):
            return []
        if obj.status == ProvenanceStatus.EVALUATING:
            return [
                ObjectAction("approve", _("Approve the incorporation")),
                ObjectAction("reject", _("Reject"), note_required=True, dangerous=True),
            ]
        if obj.status == ProvenanceStatus.APPROVED:
            return [
                ObjectAction(
                    "withdraw",
                    _("Withdraw (also retires its assets)"),
                    note_required=True,
                    dangerous=True,
                )
            ]
        return []

    def run_object_action(self, request: HttpRequest, obj: Any, action: str, note: str) -> Any:
        operations = {
            "approve": services.approve_provenance,
            "reject": services.reject_provenance,
            "withdraw": services.withdraw_provenance,
        }
        return _run(operations[action], obj, request.user, note)

    def get_status_summary(self, request: HttpRequest, obj: ProvenanceRecord) -> list:
        summary = [(_("Status"), obj.get_status_display())]
        if obj.status == ProvenanceStatus.EVALUATING:
            pending = obj.approval_errors()
            summary.append(
                (_("Pending steps"), " ".join(pending) if pending else _("None: ready to approve."))
            )
        return summary


class AssetFileInline(RoleBasedAdminMixin, admin.TabularInline):
    model = AssetFile
    extra = 0
    fields = ("lod", "file_format", "storage_key", "size_bytes", "checksum_sha256", "compression")

    def has_add_permission(self, request: HttpRequest, obj: Any = None) -> bool:
        return super().has_add_permission(request) and _asset_editable(obj)

    def has_change_permission(self, request: HttpRequest, obj: Any = None) -> bool:
        return super().has_change_permission(request, obj) and _asset_editable(obj)

    def has_delete_permission(self, request: HttpRequest, obj: Any = None) -> bool:
        return super().has_delete_permission(request, obj) and _asset_editable(obj)


def _asset_editable(asset: Any) -> bool:
    return asset is None or asset.status == AssetStatus.PROPOSED


@admin.register(AnatomicalAsset)
class AnatomicalAssetAdmin(
    ObjectActionsAdminMixin, AuditedAdminMixin, RoleBasedAdminMixin, admin.ModelAdmin
):
    list_display = (
        "title",
        "asset_type",
        "version",
        "region",
        "layer",
        "status",
        "provenance",
        "is_fictitious",
    )
    list_filter = ("status", "asset_type", "layer", "region", "is_fictitious")
    search_fields = ("title", "provenance__code", "provenance__material")
    autocomplete_fields = ("region", "provenance")
    readonly_fields = (
        "status",
        "proposed_by",
        "approved_by",
        "approved_at",
        "created_at",
        "updated_at",
    )
    inlines = (AssetFileInline,)

    def save_model(self, request: HttpRequest, obj: AnatomicalAsset, form, change: bool) -> None:
        if not change:
            obj.proposed_by = request.user
        super().save_model(request, obj, form, change)

    def has_change_permission(self, request: HttpRequest, obj: Any = None) -> bool:
        return super().has_change_permission(request, obj) and _asset_editable(obj)

    def has_delete_permission(self, request: HttpRequest, obj: Any = None) -> bool:
        return False  # Se retira para conservar la trazabilidad.

    def get_object_actions(self, request: HttpRequest, obj: AnatomicalAsset) -> list[ObjectAction]:
        actions = []
        if obj.status == AssetStatus.PROPOSED:
            actions.append(ObjectAction("approve", _("Approve the asset")))
        if obj.status != AssetStatus.RETIRED:
            actions.append(ObjectAction("retire", _("Retire"), note_required=True, dangerous=True))
        return actions if has_any_role(request.user, self.edit_roles) else []

    def run_object_action(self, request: HttpRequest, obj: Any, action: str, note: str) -> Any:
        if action == "approve":
            return _run(services.approve_asset, obj, request.user)
        return _run(services.retire_asset, obj, request.user, note)

    def get_status_summary(self, request: HttpRequest, obj: AnatomicalAsset) -> list:
        summary = [(_("Status"), obj.get_status_display())]
        if obj.status == AssetStatus.PROPOSED:
            pending = obj.approval_errors()
            summary.append(
                (_("Pending steps"), " ".join(pending) if pending else _("None: ready to approve."))
            )
        return summary


@admin.register(AssetStructureMapping)
class AssetStructureMappingAdmin(AuditedAdminMixin, RoleBasedAdminMixin, admin.ModelAdmin):
    list_display = ("node_name", "asset", "structure", "laterality", "status", "verified_by")
    list_filter = ("status", "laterality", "asset")
    list_select_related = ("asset", "structure", "verified_by")
    search_fields = ("node_name", "structure__code", "structure__names__text", "asset__title")
    autocomplete_fields = ("asset", "structure")
    readonly_fields = ("status", "verified_by", "verified_at")
    actions = ("verify_selected", "reject_selected")

    def has_change_permission(self, request: HttpRequest, obj: Any = None) -> bool:
        editable = obj is None or obj.asset.status != AssetStatus.RETIRED
        return super().has_change_permission(request, obj) and editable

    def save_model(
        self, request: HttpRequest, obj: AssetStructureMapping, form, change: bool
    ) -> None:
        # Cambiar el nodo, la estructura o el lado invalida la verificación anterior.
        if change and {"node_name", "structure", "laterality"} & set(form.changed_data):
            obj.status = MappingStatus.PENDING
            obj.verified_by, obj.verified_at = None, None
        super().save_model(request, obj, form, change)

    def _review(self, request: HttpRequest, queryset, status: str) -> None:
        done = 0
        for mapping in queryset:
            try:
                services.set_mapping_status(mapping, request.user, status)
            except services.AssetError as exc:
                for message in exc.messages:
                    self.message_user(request, f"{mapping}: {message}", messages.ERROR)
            else:
                done += 1
        if done:
            self.message_user(request, _("%(count)d mappings updated.") % {"count": done})

    @admin.action(description=gettext_lazy("Verify the selected mappings"))
    def verify_selected(self, request: HttpRequest, queryset) -> None:
        self._review(request, queryset, MappingStatus.VERIFIED)

    @admin.action(description=gettext_lazy("Reject the selected mappings"))
    def reject_selected(self, request: HttpRequest, queryset) -> None:
        self._review(request, queryset, MappingStatus.REJECTED)
