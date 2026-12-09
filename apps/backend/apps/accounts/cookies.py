"""Cookie httpOnly que transporta el refresh token del cliente web."""

from django.conf import settings
from django.http import HttpRequest, HttpResponse


def _config() -> dict:
    return settings.AUTH_REFRESH_COOKIE


def read_refresh_cookie(request: HttpRequest) -> str | None:
    return request.COOKIES.get(_config()["NAME"]) or None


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


def clear_refresh_cookie(response: HttpResponse) -> None:
    config = _config()
    response.delete_cookie(
        config["NAME"],
        path=config["PATH"],
        domain=config["DOMAIN"],
        samesite=config["SAMESITE"],
    )
