"""Comprobaciones de estado de las dependencias del backend (PostgreSQL y Redis)."""

import logging
import time
import uuid
from dataclasses import dataclass, field
from datetime import UTC, datetime
from typing import Literal

from django.conf import settings
from django.core.cache import cache
from django.db import connection

logger = logging.getLogger(__name__)

CheckStatus = Literal["ok", "error"]
HEALTH_STATUS_CHOICES = ("ok", "error")


@dataclass(frozen=True)
class CheckResult:
    status: CheckStatus
    latency_ms: float


@dataclass(frozen=True)
class HealthReport:
    database: CheckResult
    cache: CheckResult
    service: str = "anatomy-lab-3d-api"
    version: str = field(default_factory=lambda: settings.APP_VERSION)
    timestamp: datetime = field(default_factory=lambda: datetime.now(UTC))

    @property
    def is_healthy(self) -> bool:
        return self.database.status == "ok" and self.cache.status == "ok"

    @property
    def status(self) -> CheckStatus:
        return "ok" if self.is_healthy else "error"

    @property
    def checks(self) -> dict[str, CheckResult]:
        return {"database": self.database, "cache": self.cache}


def _elapsed_ms(start: float) -> float:
    return round((time.perf_counter() - start) * 1000, 2)


def check_database() -> CheckResult:
    start = time.perf_counter()
    try:
        with connection.cursor() as cursor:
            cursor.execute("SELECT 1")
            cursor.fetchone()
    except Exception:
        # El detalle se registra en el servidor; nunca se expone al cliente.
        logger.exception("Health check: la base de datos no responde.")
        return CheckResult(status="error", latency_ms=_elapsed_ms(start))
    return CheckResult(status="ok", latency_ms=_elapsed_ms(start))


def check_cache() -> CheckResult:
    start = time.perf_counter()
    key = f"health-check:{uuid.uuid4().hex}"
    try:
        cache.set(key, "ok", timeout=10)
        value = cache.get(key)
        cache.delete(key)
    except Exception:
        logger.exception("Health check: Redis (caché) no responde.")
        return CheckResult(status="error", latency_ms=_elapsed_ms(start))
    if value != "ok":
        logger.error("Health check: la caché devolvió un valor inesperado.")
        return CheckResult(status="error", latency_ms=_elapsed_ms(start))
    return CheckResult(status="ok", latency_ms=_elapsed_ms(start))


def run_health_checks() -> HealthReport:
    return HealthReport(database=check_database(), cache=check_cache())
