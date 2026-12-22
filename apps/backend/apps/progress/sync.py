"""Sincronización del progreso hecho sin conexión en la app móvil (ADR 0043).

Cada evento lleva un identificador que genera la app: reenviarlo (un reintento tras un corte
de red) no lo aplica dos veces. Los eventos se aplican en orden, con la fecha en que
ocurrieron, y cada uno recibe su resultado:

- ``APPLIED``: aplicado ahora;
- ``DUPLICATE``: ya se había recibido (se devuelve el resultado de entonces en ``previous`` y,
  si se rechazó, su motivo: la app pudo perder la primera respuesta por un corte de red);
- ``REJECTED`` con un motivo: ``not_published`` (la actividad ya no está publicada),
  ``stale_version`` (un paso de otra versión), ``step_out_of_range``, ``future`` o ``too_old``.
"""

from dataclasses import dataclass
from datetime import datetime, timedelta
from typing import Any
from uuid import UUID

from django.db import IntegrityError, transaction
from django.utils import timezone

from apps.learning.choices import LearningKind
from apps.learning.models import PublishedLearningItem

from . import services
from .models import ProgressSyncEvent, SyncEventStatus, SyncEventType

MAX_EVENTS = 200
MAX_AGE = timedelta(days=30)
# Margen para relojes de dispositivos algo adelantados.
CLOCK_SKEW = timedelta(minutes=5)
SYNC_KINDS = (LearningKind.LESSON, LearningKind.TOUR, LearningKind.DISSECTION)
DUPLICATE = "DUPLICATE"


@dataclass(frozen=True)
class SyncEvent:
    id: UUID
    type: str
    kind: str
    slug: str
    occurred_at: datetime
    version: int | None = None
    position: int | None = None


def _check(user: Any, event: SyncEvent, now: datetime) -> tuple[PublishedLearningItem | None, str]:
    """La actividad publicada y, si el evento no se puede aplicar, el motivo."""
    if event.occurred_at > now + CLOCK_SKEW:
        return None, "future"
    if event.occurred_at < now - MAX_AGE:
        return None, "too_old"
    published = PublishedLearningItem.objects.filter(kind=event.kind, slug=event.slug).first()
    if published is None or event.kind not in SYNC_KINDS:
        return None, "not_published"
    if not services.can_follow(user, published):
        return published, "plus_required"
    if event.type == SyncEventType.STEP:
        if event.version != published.version:
            return published, "stale_version"
        if event.position is None or not 0 <= event.position < published.step_count:
            return published, "step_out_of_range"
    return published, ""


def _apply(user: Any, event: SyncEvent, published: PublishedLearningItem) -> None:
    occurred_at = min(event.occurred_at, timezone.now())
    if event.type == SyncEventType.STEP:
        services.record_step(user, published, event.position or 0, now=occurred_at)
    else:
        # Completar se acepta aunque la versión haya cambiado: se completó lo que había.
        services.complete(user, published, now=occurred_at)


def apply_events(user: Any, events: list[SyncEvent]) -> list[dict[str, Any]]:
    now = timezone.now()
    results: list[dict[str, Any]] = []
    for event in sorted(events, key=lambda item: item.occurred_at):
        previous = ProgressSyncEvent.objects.filter(user=user, client_id=event.id).first()
        if previous is not None:
            results.append(_result(event, DUPLICATE, previous.reason, previous.status))
            continue
        published, reason = _check(user, event, now)
        status = SyncEventStatus.REJECTED if reason else SyncEventStatus.APPLIED
        try:
            with transaction.atomic():
                ProgressSyncEvent.objects.create(
                    user=user,
                    client_id=event.id,
                    event_type=event.type,
                    kind=event.kind,
                    slug=event.slug,
                    item_version=event.version,
                    position=event.position,
                    occurred_at=event.occurred_at,
                    status=status,
                    reason=reason,
                )
                if published is not None and not reason:
                    _apply(user, event, published)
        except IntegrityError:
            # Otro envío simultáneo con el mismo evento lo registró antes.
            results.append(_result(event, DUPLICATE, "", None))
            continue
        results.append(_result(event, status, reason, None))
    order = {event.id: index for index, event in enumerate(events)}
    return sorted(results, key=lambda result: order[result["id"]])


def _result(event: SyncEvent, status: str, reason: str, previous: str | None) -> dict[str, Any]:
    return {"id": event.id, "status": status, "reason": reason or None, "previous": previous}
