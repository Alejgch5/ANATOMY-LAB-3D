"""Registro de auditoría: redacción de secretos y valores acotados."""

import pytest
from django.contrib.auth.models import AnonymousUser

from apps.core import audit
from apps.core.models import AuditAction, AuditLog

pytestmark = pytest.mark.django_db


def test_sensitive_fields_are_never_written(student) -> None:
    entry = audit.record(
        student,
        AuditAction.UPDATE,
        student,
        changes={"password": "secreta", "first_name": {"old": "Ana", "new": "Eva"}},
    )

    assert entry.changes["password"] == "***"
    assert entry.changes["first_name"] == {"old": "Ana", "new": "Eva"}
    assert entry.target_type == "accounts.user"
    assert entry.target_id == str(student.pk)


def test_values_are_serializable_and_bounded(student) -> None:
    entry = audit.record(
        AnonymousUser(),
        AuditAction.SECURITY,
        target_type="accounts.user",
        target_id="x",
        changes={"user": student, "long": "a" * 2000, "items": (1, "dos", None)},
    )

    entry.refresh_from_db()
    assert entry.actor is None  # los anónimos no figuran como actores
    assert entry.changes["user"] == str(student)
    assert len(entry.changes["long"]) == audit.MAX_VALUE_LENGTH
    assert entry.changes["items"] == [1, "dos", None]
    assert str(entry).startswith("Evento de seguridad")
    assert AuditLog.objects.count() == 1
