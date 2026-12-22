"""Comprobación de salud para el ``HEALTHCHECK`` de la imagen de producción (ADR 0052).

Sin opciones, comprueba la base de datos y Redis directamente. Con ``--http`` pide
``/api/v1/health/live/`` al servidor de la propia imagen, con un ``Host`` permitido.
"""

import urllib.error
import urllib.request
from typing import Any

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError, CommandParser

from apps.core.health import run_health_checks

LIVE_PATH = "/api/v1/health/live/"


def allowed_host() -> str:
    """El primer host permitido concreto (``.example.com`` es ``example.com``)."""
    for host in settings.ALLOWED_HOSTS:
        if host and host != "*":
            return host.lstrip(".")
    return "localhost"


class Command(BaseCommand):
    help = "Comprueba la salud del backend (dependencias o, con --http, el propio servidor)."

    def add_arguments(self, parser: CommandParser) -> None:
        parser.add_argument("--http", action="store_true", help=f"Pide {LIVE_PATH} al servidor.")
        parser.add_argument("--port", type=int, default=8000)
        parser.add_argument("--timeout", type=float, default=5.0)

    def handle(self, *args: Any, **options: Any) -> None:
        if options["http"]:
            self._check_http(options["port"], options["timeout"])
        else:
            report = run_health_checks()
            if not report.is_healthy:
                failed = ", ".join(n for n, c in report.checks.items() if c.status != "ok")
                raise CommandError(f"Dependencias con fallos: {failed}.")
        self.stdout.write("ok")

    def _check_http(self, port: int, timeout: float) -> None:
        request = urllib.request.Request(
            f"http://127.0.0.1:{port}{LIVE_PATH}",
            headers={"Host": allowed_host(), "X-Forwarded-Proto": "https"},
        )
        # Sin proxies: la petición no sale del contenedor.
        opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
        try:
            with opener.open(request, timeout=timeout) as response:
                if response.status != 200:
                    raise CommandError(f"{LIVE_PATH} respondió {response.status}.")
        except urllib.error.HTTPError as error:
            raise CommandError(f"{LIVE_PATH} respondió {error.code}.") from error
        except (urllib.error.URLError, OSError) as error:
            raise CommandError(f"El servidor no responde: {error}.") from error
