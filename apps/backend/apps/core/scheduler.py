"""Latido de las tareas periódicas (ADR 0053).

``beat`` programa ``core.heartbeat`` cada minuto y un worker lo ejecuta: si el último latido es
antiguo, falla ``beat``, los workers o el broker, y con ellos la caducidad de las
suscripciones, la purga de tokens y la publicación de resultados.
"""

from dataclasses import dataclass
from datetime import UTC, datetime

from django.conf import settings
from django.core.cache import cache

HEARTBEAT_CACHE_KEY = "core:scheduler-heartbeat"


@dataclass(frozen=True)
class SchedulerReport:
    last_heartbeat: datetime | None
    age_seconds: float | None
    max_age_seconds: int

    @property
    def is_healthy(self) -> bool:
        return self.age_seconds is not None and self.age_seconds <= self.max_age_seconds

    @property
    def status(self) -> str:
        return "ok" if self.is_healthy else "error"


def record_heartbeat(now: datetime | None = None) -> datetime:
    now = now or datetime.now(UTC)
    # Se conserva el doble del máximo: después ya no aporta nada.
    cache.set(HEARTBEAT_CACHE_KEY, now.isoformat(), timeout=settings.SCHEDULER_MAX_AGE_SECONDS * 2)
    return now


def scheduler_report(now: datetime | None = None) -> SchedulerReport:
    now = now or datetime.now(UTC)
    raw = cache.get(HEARTBEAT_CACHE_KEY)
    last = datetime.fromisoformat(raw) if raw else None
    age = round((now - last).total_seconds(), 1) if last else None
    return SchedulerReport(
        last_heartbeat=last, age_seconds=age, max_age_seconds=settings.SCHEDULER_MAX_AGE_SECONDS
    )
