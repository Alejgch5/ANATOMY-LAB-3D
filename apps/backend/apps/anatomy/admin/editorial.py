"""Comportamiento editorial común de la administración (estructuras y relaciones).

- Solo las copias de trabajo en borrador son editables; el resto se muestra en modo
  lectura con los botones de las transiciones disponibles para el usuario.
- Solo se borra lo que nunca se publicó; lo publicado se retira (DEPRECATE).
"""

from typing import Any

from django.http import HttpRequest
from django.utils.translation import gettext as _
from django.utils.translation import gettext_lazy

from apps.accounts.roles import RoleCode
from apps.core.admin import (
    EDITOR_ROLES,
    ActionError,
    AuditedAdminMixin,
    ObjectAction,
    ObjectActionsAdminMixin,
    RoleBasedAdminMixin,
)
from apps.core.editorial import NOTE_REQUIRED, EditorialAction
from apps.review.admin_mixins import AcademicReviewAdminMixin

from ..services.editorial import EditorialError, apply_transition, available_actions

EDITORIAL_FIELDS = (
    "editorial_status",
    "version",
    "is_live",
    "created_by",
    "submitted_by",
    "submitted_at",
    "verified_by",
    "verified_at",
    "published_by",
    "published_at",
    "deprecated_reason",
    "created_at",
    "updated_at",
)
EDITORIAL_FIELDSET = (
    gettext_lazy("Editorial workflow"),
    {"classes": ("collapse",), "fields": EDITORIAL_FIELDS},
)
# El revisor académico consulta el contenido completo, pero no lo edita (ADR 0032).
VIEW_ROLES = (*EDITOR_ROLES, RoleCode.ACADEMIC_REVIEWER)
NOTE_LABELS = {
    EditorialAction.REQUEST_CHANGES: gettext_lazy("Changes requested"),
    EditorialAction.DEPRECATE: gettext_lazy("Reason for deprecation"),
}


class EditorialAdminMixin(
    AcademicReviewAdminMixin, ObjectActionsAdminMixin, AuditedAdminMixin, RoleBasedAdminMixin
):
    view_roles = VIEW_ROLES

    def has_change_permission(self, request: HttpRequest, obj: Any = None) -> bool:
        return super().has_change_permission(request, obj) and (obj is None or obj.is_editable)

    def has_delete_permission(self, request: HttpRequest, obj: Any = None) -> bool:
        return super().has_delete_permission(request, obj) and (obj is None or obj.can_be_deleted)

    def get_actions(self, request: HttpRequest) -> dict:
        # El borrado masivo no comprobaría la regla de cada objeto.
        actions = super().get_actions(request)
        actions.pop("delete_selected", None)
        return actions

    def get_object_actions(self, request: HttpRequest, obj: Any) -> list[ObjectAction]:
        return [
            ObjectAction(
                code=action,
                label=str(EditorialAction(action).label),
                note_required=action in NOTE_REQUIRED,
                note_label=str(NOTE_LABELS.get(action, "")),
                dangerous=action == EditorialAction.DEPRECATE,
            )
            for action in available_actions(obj, request.user)
        ]

    def run_object_action(self, request: HttpRequest, obj: Any, action: str, note: str) -> Any:
        try:
            return apply_transition(obj, action, request.user, note)
        except EditorialError as exc:
            raise ActionError(exc.messages) from exc

    def get_status_summary(self, request: HttpRequest, obj: Any) -> list[tuple[str, str]]:
        summary = [
            (_("Editorial status"), obj.get_editorial_status_display()),
            (_("Published version"), str(obj.version) if obj.version else "—"),
            (_("Visible to students"), _("Yes") if obj.is_live else _("No")),
        ]
        if obj.is_fictitious:
            summary.append((_("Data"), _("Fictitious (development and tests only)")))
        # Revisión académica de la versión publicada (AcademicReviewAdminMixin).
        summary += super().get_status_summary(request, obj)
        if not obj.is_editable:
            summary.append(
                (
                    _("Editing"),
                    _("Only drafts can be edited. Use the actions above to change the status."),
                )
            )
        return summary


class EditorialInlineMixin(RoleBasedAdminMixin):
    """Las tablas en línea siguen el estado de la unidad editorial a la que pertenecen."""

    extra = 0
    view_roles = VIEW_ROLES

    @staticmethod
    def _editable(obj: Any) -> bool:
        return obj is None or obj.is_editable

    def has_add_permission(self, request: HttpRequest, obj: Any = None) -> bool:
        return super().has_add_permission(request) and self._editable(obj)

    def has_change_permission(self, request: HttpRequest, obj: Any = None) -> bool:
        return super().has_change_permission(request, obj) and self._editable(obj)

    def has_delete_permission(self, request: HttpRequest, obj: Any = None) -> bool:
        return super().has_delete_permission(request, obj) and self._editable(obj)
