"""Piezas comunes de la administración: permisos por rol, auditoría y acciones por objeto."""

from dataclasses import dataclass
from typing import Any

from django.contrib import admin, messages
from django.contrib.admin.utils import unquote
from django.core.exceptions import PermissionDenied
from django.db import models
from django.http import Http404, HttpRequest, HttpResponse, HttpResponseRedirect
from django.template.response import TemplateResponse
from django.urls import path, reverse
from django.utils.translation import gettext as _

from apps.accounts.roles import RoleCode

from . import audit
from .models import AuditAction, AuditLog

EDITOR_ROLES = (RoleCode.ANATOMY_EDITOR, RoleCode.SYSTEM_ADMIN)
# Las URL sin esquema se interpretan como https (comportamiento de Django 6).
URL_FIELD_OVERRIDES = {models.URLField: {"assume_scheme": "https"}}
ADMIN_ROLES = (RoleCode.SYSTEM_ADMIN,)


def has_any_role(user: Any, roles: tuple[str, ...]) -> bool:
    return bool(
        user
        and user.is_authenticated
        and user.is_active
        and (user.is_superuser or user.has_role(*roles))
    )


class RoleBasedAdminMixin:
    """Permisos de la administración según los roles de la plataforma."""

    view_roles: tuple[str, ...] = EDITOR_ROLES
    edit_roles: tuple[str, ...] = EDITOR_ROLES
    delete_roles: tuple[str, ...] | None = None  # None = mismos roles que edición

    def _allowed(self, request: HttpRequest, roles: tuple[str, ...]) -> bool:
        return has_any_role(request.user, roles)

    def has_module_permission(self, request: HttpRequest) -> bool:
        return self._allowed(request, self.view_roles)

    def has_view_permission(self, request: HttpRequest, obj: Any = None) -> bool:
        return self._allowed(request, self.view_roles)

    def has_add_permission(self, request: HttpRequest, *args: Any) -> bool:
        return self._allowed(request, self.edit_roles)

    def has_change_permission(self, request: HttpRequest, obj: Any = None) -> bool:
        return self._allowed(request, self.edit_roles)

    def has_delete_permission(self, request: HttpRequest, obj: Any = None) -> bool:
        return self._allowed(request, self.delete_roles or self.edit_roles)


class ReadOnlyAdminMixin(RoleBasedAdminMixin):
    def has_add_permission(self, request: HttpRequest, *args: Any) -> bool:
        return False

    def has_change_permission(self, request: HttpRequest, obj: Any = None) -> bool:
        return False

    def has_delete_permission(self, request: HttpRequest, obj: Any = None) -> bool:
        return False


class AuditedAdminMixin:
    """Registra en audit_logs las altas, cambios y bajas hechos desde la administración."""

    def save_model(self, request: HttpRequest, obj: Any, form: Any, change: bool) -> None:
        if not change and hasattr(obj, "created_by_id") and obj.created_by_id is None:
            obj.created_by = request.user
        super().save_model(request, obj, form, change)
        action = AuditAction.UPDATE if change else AuditAction.CREATE
        audit.record(request.user, action, obj, changes=audit.form_changes(form))

    def delete_model(self, request: HttpRequest, obj: Any) -> None:
        target = {
            "target_type": obj._meta.label_lower,
            "target_id": str(obj.pk),
            "target_repr": str(obj),
        }
        super().delete_model(request, obj)
        audit.record(request.user, AuditAction.DELETE, **target)

    def delete_queryset(self, request: HttpRequest, queryset: Any) -> None:
        for obj in queryset:
            self.delete_model(request, obj)

    def save_formset(self, request: HttpRequest, form: Any, formset: Any, change: bool) -> None:
        deleted = [
            (inline.instance._meta.label_lower, str(inline.instance.pk), str(inline.instance))
            for inline in formset.deleted_forms
            if inline.instance.pk is not None
        ]
        super().save_formset(request, form, formset, change)
        for obj in formset.new_objects:
            audit.record(request.user, AuditAction.CREATE, obj)
        for obj, fields in formset.changed_objects:
            audit.record(
                request.user,
                AuditAction.UPDATE,
                obj,
                changes={field: getattr(obj, field, None) for field in fields},
            )
        for target_type, target_id, target_repr in deleted:
            audit.record(
                request.user,
                AuditAction.DELETE,
                target_type=target_type,
                target_id=target_id,
                target_repr=target_repr,
            )


@dataclass(frozen=True)
class ObjectAction:
    code: str
    label: str
    note_required: bool = False
    note_label: str = ""
    dangerous: bool = False


class ActionError(Exception):
    def __init__(self, messages_: list[str]):
        super().__init__("; ".join(messages_))
        self.messages = messages_


class ObjectActionsAdminMixin:
    """Botones de acción en la ficha de un objeto, con confirmación y nota opcional.

    Las subclases definen ``get_object_actions`` y ``run_object_action``. La lógica de
    negocio vive en los servicios: aquí solo se presenta y se confirma.
    """

    change_form_template = "admin/anatomy_lab/change_form_with_actions.html"
    action_template = "admin/anatomy_lab/object_action_confirm.html"

    def get_object_actions(self, request: HttpRequest, obj: Any) -> list[ObjectAction]:
        return []

    def run_object_action(self, request: HttpRequest, obj: Any, action: str, note: str) -> Any:
        raise NotImplementedError

    def get_status_summary(self, request: HttpRequest, obj: Any) -> list[tuple[str, str]]:
        return []

    def get_object_links(self, request: HttpRequest, obj: Any) -> list[tuple[str, str]]:
        """Enlaces de la ficha que llevan a otra vista (etiqueta, URL)."""
        return []

    def get_urls(self) -> list:
        info = self.opts.app_label, self.opts.model_name
        custom = [
            path(
                "<path:object_id>/action/<str:action>/",
                self.admin_site.admin_view(self.object_action_view),
                name="{}_{}_object_action".format(*info),
            )
        ]
        return custom + super().get_urls()

    def _action_url(self, obj: Any, action: str) -> str:
        info = self.opts.app_label, self.opts.model_name
        return reverse(f"{self.admin_site.name}:%s_%s_object_action" % info, args=[obj.pk, action])

    def changeform_view(
        self,
        request: HttpRequest,
        object_id: str | None = None,
        form_url: str = "",
        extra_context: dict | None = None,
    ) -> HttpResponse:
        extra_context = extra_context or {}
        if object_id:
            obj = self.get_object(request, unquote(object_id))
            if obj is not None:
                extra_context["object_actions"] = [
                    {"action": action, "url": self._action_url(obj, action.code)}
                    for action in self.get_object_actions(request, obj)
                ]
                extra_context["status_summary"] = self.get_status_summary(request, obj)
                extra_context["object_links"] = self.get_object_links(request, obj)
        return super().changeform_view(request, object_id, form_url, extra_context)

    def object_action_view(self, request: HttpRequest, object_id: str, action: str) -> HttpResponse:
        obj = self.get_object(request, unquote(object_id))
        if obj is None:
            raise Http404
        if not self.has_view_permission(request, obj):
            raise PermissionDenied
        available = {item.code: item for item in self.get_object_actions(request, obj)}
        change_url = reverse(
            f"{self.admin_site.name}:{self.opts.app_label}_{self.opts.model_name}_change",
            args=[obj.pk],
        )
        if action not in available:
            self.message_user(request, _("This action is not available."), messages.ERROR)
            return HttpResponseRedirect(change_url)
        item = available[action]
        error = ""
        if request.method == "POST":
            note = request.POST.get("note", "").strip()
            if item.note_required and not note:
                error = _("Explain the reason in the note.")
            else:
                try:
                    self.run_object_action(request, obj, action, note)
                except ActionError as exc:
                    for message in exc.messages:
                        self.message_user(request, message, messages.ERROR)
                else:
                    self.message_user(
                        request,
                        _("Done: %(action)s.") % {"action": item.label},
                        messages.SUCCESS,
                    )
                return HttpResponseRedirect(change_url)
        context = {
            **self.admin_site.each_context(request),
            "opts": self.opts,
            "object": obj,
            "item": item,
            "error": error,
            "change_url": change_url,
            "title": item.label,
        }
        return TemplateResponse(request, self.action_template, context)


@admin.register(AuditLog)
class AuditLogAdmin(ReadOnlyAdminMixin, admin.ModelAdmin):
    view_roles = ADMIN_ROLES
    list_display = ("created_at", "actor", "action", "target_type", "target_repr")
    list_filter = ("action", "target_type")
    search_fields = ("target_repr", "target_id", "actor__email")
    date_hierarchy = "created_at"
    readonly_fields = (
        "created_at",
        "actor",
        "action",
        "target_type",
        "target_id",
        "target_repr",
        "changes",
    )
