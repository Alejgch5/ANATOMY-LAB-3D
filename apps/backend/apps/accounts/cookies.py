"""Cookie httpOnly que transporta el refresh token del cliente web.

Con ella va un indicador sin secreto (``SESSION_HINT_COOKIE``, legible por la web) que solo dice
que hay una sesión que renovar: sin él, la web no pide /auth/refresh/ al arrancar y una visita
anónima no produce un 401 (ADR 0004 y 0053). El indicador no autoriza nada.
"""

from django.conf import settings
from django.http import HttpRequest, HttpResponse


def _config() -> dict:
    return settings.AUTH_REFRESH_COOKIE


def read_refresh_cookie(request: HttpRequest) -> str | None:
    return request.COOKIES.get(_config()["NAME"]) or None


SESSION_HINT_COOKIE = "alab_has_session"


def set_refresh_cookie(response: HttpResponse, token: str) -> None:
    config = _config()
    lifetime = settings.SIMPLE_JWT["REFRESH_TOKEN_LIFETIME"]
    response.set_cookie(
        config["NAME"],
        token,
        max_age=int(lifetime.total_seconds()),
        path=config["PATH"],
        domain=config["DOMAIN"],
        secure=config["SECURE"],
        httponly=True,
        samesite=config["SAMESITE"],
    )
    response.set_cookie(
        SESSION_HINT_COOKIE,
        "1",
        max_age=int(lifetime.total_seconds()),
        path="/",
        domain=config["DOMAIN"],
        secure=config["SECURE"],
        httponly=False,
        samesite=config["SAMESITE"],
    )


def clear_refresh_cookie(response: HttpResponse) -> None:
    config = _config()
    response.delete_cookie(
        config["NAME"],
        path=config["PATH"],
        domain=config["DOMAIN"],
        samesite=config["SAMESITE"],
    )
    response.delete_cookie(
        SESSION_HINT_COOKIE, path="/", domain=config["DOMAIN"], samesite=config["SAMESITE"]
    )
