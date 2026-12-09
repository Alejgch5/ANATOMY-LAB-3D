"""Registro de auditoría (tabla audit_logs).

Los servicios y la administración llaman a :func:`record` en la misma transacción
que el cambio: si el cambio se deshace, su entrada de auditoría también.
"""

from collections.abc import Iterable, Mapping
from typing import Any

from django.db import models

from .models import AuditAction, AuditLog

# Campos cuyo valor nunca se escribe en la auditoría.
SENSITIVE_FIELDS = frozenset({"password", "password1", "password2"})
MAX_VALUE_LENGTH = 500


def _jsonable(value: Any) -> Any:
    """Convierte un valor a un tipo serializable y de tamaño acotado."""
    if value is None or isinstance(value, bool | int | float):
        return value
    if isinstance(value, models.Model):
        return str(value)[:MAX_VALUE_LENGTH]
    if isinstance(value, Mapping):
        return {str(key): _jsonable(item) for key, item in value.items()}
    if isinstance(value, Iterable) and not isinstance(value, str | bytes):
        return [_jsonable(item) for item in value]
    return str(value)[:MAX_VALUE_LENGTH]


def _clean(changes: Mapping[str, Any]) -> dict[str, Any]:
    return {
        str(key): ("***" if key in SENSITIVE_FIELDS else _jsonable(value))
        for key, value in changes.items()
    }


def record(
    actor: Any,
    action: AuditAction | str,
    target: models.Model | None = None,
    *,
    target_type: str = "",
    target_id: str = "",
    target_repr: str = "",
    changes: Mapping[str, Any] | None = None,
) -> AuditLog:
    """Guarda una entrada de auditoría.

    ``target`` identifica el objeto afectado; si no existe (p. ej., un evento de
    seguridad) se pueden indicar ``target_type``, ``target_id`` y ``target_repr``.
    """
    if target is not None:
        target_type = target._meta.label_lower
        target_id = str(target.pk)
        target_repr = str(target)
    if actor is not None and not getattr(actor, "is_authenticated", False):
        actor = None
    return AuditLog.objects.create(
        actor=actor,
        action=action,
        target_type=target_type,
        target_id=target_id,
        target_repr=target_repr[:255],
        changes=_clean(changes or {}),
    )


def form_changes(form: Any) -> dict[str, dict[str, Any]]:
    """Cambios de un ModelForm como ``{campo: {"old": ..., "new": ...}}``."""
    return {
        name: {"old": form.initial.get(name), "new": form.cleaned_data.get(name)}
        for name in form.changed_data
        if name not in SENSITIVE_FIELDS
    }
