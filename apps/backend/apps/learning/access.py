"""Acceso a las actividades según el plan (ADR 0048)."""

from typing import Any

from apps.subscriptions.entitlements import has_plus

from .choices import LearningAccess


def can_follow(user: Any, published: Any) -> bool:
    """Las actividades Plus (contenido complementario y casos ampliados) exigen el plan Plus."""
    return published.access != LearningAccess.PLUS or has_plus(user)
