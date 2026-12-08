"""Emisión, rotación y revocación de tokens JWT (sobre djangorestframework-simplejwt).

- access token: vida corta; el cliente web lo guarda solo en memoria.
- refresh token: vida larga; viaja en una cookie httpOnly y se rota en cada uso.
  El token usado pasa a la lista negra, de modo que no puede reutilizarse.
"""

import contextlib
from dataclasses import dataclass

from django.db import transaction
from django.utils.translation import gettext_lazy as _
from rest_framework import exceptions
from rest_framework_simplejwt.exceptions import InvalidToken, TokenError
from rest_framework_simplejwt.settings import api_settings
from rest_framework_simplejwt.token_blacklist.models import OutstandingToken
from rest_framework_simplejwt.tokens import RefreshToken

from .models import User


@dataclass(frozen=True)
class TokenPair:
    access: str
    refresh: str


def issue_tokens(user: User) -> TokenPair:
    refresh = RefreshToken.for_user(user)
    return TokenPair(access=str(refresh.access_token), refresh=str(refresh))


def rotate_refresh_token(raw_refresh: str) -> tuple[User, TokenPair]:
    """Valida un refresh token, lo invalida y emite un par nuevo.

    Lanza ``InvalidToken`` si el token es inválido, ha caducado o ya se usó, y
    ``AuthenticationFailed`` si la cuenta no existe o está desactivada.
    """
    refresh = _load_refresh_token(raw_refresh)
    jti = refresh[api_settings.JTI_CLAIM]

    with transaction.atomic():
        # Bloquea la fila del token: dos rotaciones simultáneas del mismo token se
        # serializan y la segunda encuentra el token ya en la lista negra.
        # order_by() elimina el orden por defecto (por usuario), que añadiría un LEFT JOIN
        # incompatible con FOR UPDATE en PostgreSQL.
        list(
            OutstandingToken.objects.select_for_update(of=("self",))
            .filter(jti=jti)
            .order_by()
            .values_list("id", flat=True)
        )
        refresh = _load_refresh_token(raw_refresh)

        user = User.objects.filter(pk=refresh.get(api_settings.USER_ID_CLAIM)).first()
        if user is None or not user.is_active:
            raise exceptions.AuthenticationFailed(
                _("The account is not available."), code="account_unavailable"
            )

        refresh.blacklist()
        return user, issue_tokens(user)


def revoke_refresh_token(raw_refresh: str) -> None:
    """Invalida un refresh token (cierre de sesión). Ignora tokens ya inválidos."""
    with contextlib.suppress(TokenError):
        RefreshToken(raw_refresh).blacklist()


def _load_refresh_token(raw_refresh: str) -> RefreshToken:
    try:
        return RefreshToken(raw_refresh)
    except TokenError as exc:
        raise InvalidToken(str(exc)) from exc
