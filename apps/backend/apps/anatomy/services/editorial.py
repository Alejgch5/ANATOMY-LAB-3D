"""Flujo editorial de estructuras y relaciones (sección 17; ADR 0012).

Cada transición:

1. bloquea la fila de la unidad (dos transiciones simultáneas se serializan);
2. comprueba el estado de origen, el rol del usuario y, al verificar, el principio de
   cuatro ojos (quien revisa no es quien envió);
3. valida los requisitos al enviar y al publicar;
4. al publicar, guarda una versión inmutable y actualiza las tablas de lectura;
5. deja constancia en ``audit_logs``.
"""

from collections.abc import Callable
from dataclasses import dataclass
from typing import Any

from django.db import transaction
from django.utils import timezone
from django.utils.translation import gettext as _

from apps.accounts.roles import RoleCode
from apps.core import audit
from apps.core.editorial import NOTE_REQUIRED, TRANSITIONS, EditorialAction, EditorialStatus
from apps.core.models import AuditAction

from ..choices import EntityType, VersionAction
from ..models import (
    AnatomicalStructure,
    ContentVersion,
    PublishedRelationship,
    PublishedStructure,
    StructureRelationship,
)
from . import projection, snapshots, validation

EDITOR_ROLES = (RoleCode.ANATOMY_EDITOR, RoleCode.SYSTEM_ADMIN)


class EditorialError(Exception):
    """La transición no está permitida; ``messages`` explica por qué."""

    def __init__(self, messages: list[str]):
        super().__init__("; ".join(messages))
        self.messages = messages


@dataclass(frozen=True)
class UnitHandler:
    entity_type: str
    model: type
    submission_errors: Callable[[Any], list[str]]
    snapshot: Callable[[Any, int], dict[str, Any]]
    project: Callable[[Any, dict[str, Any], Any], None]
    unproject: Callable[[Any], None]
    published_model: type


HANDLERS: dict[type, UnitHandler] = {
    AnatomicalStructure: UnitHandler(
        entity_type=EntityType.STRUCTURE,
        model=AnatomicalStructure,
        submission_errors=validation.structure_submission_errors,
        snapshot=snapshots.structure_snapshot,
        project=projection.project_structure,
        unproject=projection.unproject_structure,
        published_model=PublishedStructure,
    ),
    StructureRelationship: UnitHandler(
        entity_type=EntityType.RELATIONSHIP,
        model=StructureRelationship,
        submission_errors=validation.relationship_submission_errors,
        snapshot=snapshots.relationship_snapshot,
        project=projection.project_relationship,
        unproject=projection.unproject_relationship,
        published_model=PublishedRelationship,
    ),
}


def handler_for(unit: Any) -> UnitHandler:
    return HANDLERS[type(unit)]


def is_editor(user: Any) -> bool:
    return bool(user and user.is_authenticated and user.is_active and user.has_role(*EDITOR_ROLES))


def _blocking_reasons(unit: Any, action: str, user: Any) -> list[str]:
    """Motivos por los que ``user`` no puede aplicar ``action`` (sin validar contenido)."""
    if action not in TRANSITIONS:
        return [_("Unknown editorial action.")]
    if not is_editor(user):
        return [_("Only anatomy editors can change the editorial status.")]
    sources, _target = TRANSITIONS[action]
    if unit.editorial_status not in sources:
        return [
            _("This action is not available in the status “%(status)s”.")
            % {"status": EditorialStatus(unit.editorial_status).label}
        ]
    if action in (EditorialAction.VERIFY, EditorialAction.REQUEST_CHANGES) and (
        unit.submitted_by_id == user.pk
    ):
        return [_("The review must be done by a different person from the one who submitted.")]
    if action == EditorialAction.DEPRECATE and unit.version == 0:
        return [_("Content that was never published is deleted, not deprecated.")]
    return []


def available_actions(unit: Any, user: Any) -> list[str]:
    """Acciones que ``user`` puede intentar ahora (para mostrar los botones)."""
    return [action for action in TRANSITIONS if not _blocking_reasons(unit, action, user)]


def _record_version(handler: UnitHandler, unit: Any, action: str, snapshot: dict, user, note: str):
    ContentVersion.objects.create(
        entity_type=handler.entity_type,
        entity_id=unit.pk,
        version=unit.version,
        action=action,
        snapshot=snapshot,
        actor=user,
        note=note,
    )


def apply_transition(unit: Any, action: str, user: Any, note: str = "") -> Any:
    """Aplica una acción editorial y devuelve la unidad actualizada.

    Lanza :class:`EditorialError` si no está permitida o si la unidad no cumple los
    requisitos.
    """
    handler = handler_for(unit)
    note = note.strip()
    with transaction.atomic():
        unit = handler.model.objects.select_for_update().get(pk=unit.pk)
        errors = _blocking_reasons(unit, action, user)
        if not errors and action in NOTE_REQUIRED and not note:
            errors = [_("Explain the reason in the note.")]
        if not errors and action in (EditorialAction.SUBMIT, EditorialAction.PUBLISH):
            errors = handler.submission_errors(unit)
        if not errors and action == EditorialAction.PUBLISH:
            errors = validation.publication_guard_errors(unit)
        if errors:
            raise EditorialError(errors)

        previous = unit.editorial_status
        now = timezone.now()
        unit.editorial_status = TRANSITIONS[action][1]

        if action == EditorialAction.SUBMIT:
            unit.submitted_by, unit.submitted_at = user, now
            unit.verified_by, unit.verified_at = None, None
        elif action in (EditorialAction.WITHDRAW, EditorialAction.REQUEST_CHANGES):
            unit.verified_by, unit.verified_at = None, None
        elif action == EditorialAction.VERIFY:
            unit.verified_by, unit.verified_at = user, now
        elif action == EditorialAction.PUBLISH:
            unit.version += 1
            unit.published_by, unit.published_at = user, now
            unit.is_live = True
            snapshot = handler.snapshot(unit, unit.version)
            handler.project(unit, snapshot, now)
            _record_version(handler, unit, VersionAction.PUBLISHED, snapshot, user, note)
        elif action == EditorialAction.DEPRECATE:
            published = handler.published_model.objects.filter(pk=unit.pk).first()
            snapshot = (
                (published.card if handler.entity_type == EntityType.STRUCTURE else published.data)
                if published
                else {}
            )
            handler.unproject(unit)
            unit.is_live = False
            unit.deprecated_reason = note
            _record_version(handler, unit, VersionAction.DEPRECATED, snapshot, user, note)
        elif action == EditorialAction.REACTIVATE:
            unit.deprecated_reason = ""

        unit.save()
        audit.record(
            user,
            AuditAction.TRANSITION,
            unit,
            changes={"action": action, "from": previous, "to": unit.editorial_status, "note": note},
        )
    return unit
