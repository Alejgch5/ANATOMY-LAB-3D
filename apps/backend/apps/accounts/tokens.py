"""Emisión, rotación y revocación de tokens JWT (sobre djangorestframework-simplejwt).

- access token: vida corta; el cliente web lo guarda solo en memoria.
- refresh token: vida larga; viaja en una cookie httpOnly y se rota en cada uso.
  El token usado pasa a la lista negra, de modo que no puede reutilizarse.
- Reutilización: si vuelve a presentarse un refresh token auténtico que ya se rotó, se
  asume un robo y se cierran todas las sesiones del usuario, salvo dentro de un margen
  breve que cubre renovaciones simultáneas legítimas (ADR 0017).
"""

import contextlib
import logging
from dataclasses import dataclass
from datetime import timedelta

from django.conf import settings
from django.db import transaction
from django.utils import timezone
from django.utils.translation import gettext_lazy as _
from rest_framework import exceptions
from rest_framework_simplejwt.exceptions import InvalidToken, TokenBackendError, TokenError
from rest_framework_simplejwt.settings import api_settings
from rest_framework_simplejwt.state import token_backend
from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken, OutstandingToken
from rest_framework_simplejwt.tokens import RefreshToken

from apps.core import audit
from apps.core.models import AuditAction

from .models import User

logger = logging.getLogger(__name__)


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


def revoke_all_refresh_tokens(user_id: object) -> int:
    """Invalida todos los refresh tokens vigentes de un usuario (cierra sus sesiones)."""
    outstanding = OutstandingToken.objects.filter(
        user_id=user_id, expires_at__gt=timezone.now(), blacklistedtoken__isnull=True
    )
    tokens = [BlacklistedToken(token=token) for token in outstanding]
    BlacklistedToken.objects.bulk_create(tokens, ignore_conflicts=True)
    return len(tokens)


def _handle_possible_reuse(raw_refresh: str) -> None:
    """Cierra todas las sesiones si se reutiliza un refresh token auténtico ya rotado."""
    try:
        payload = token_backend.decode(raw_refresh, verify=True)
    except TokenBackendError:
        return  # Firma no válida o caducado: no prueba nada sobre el usuario.
    if payload.get(api_settings.TOKEN_TYPE_CLAIM) != "refresh":
        return
    blacklisted = BlacklistedToken.objects.filter(
        token__jti=payload.get(api_settings.JTI_CLAIM)
    ).first()
    if blacklisted is None:
        return
    leeway = timedelta(seconds=settings.AUTH_REFRESH_REUSE_LEEWAY_SECONDS)
    if blacklisted.blacklisted_at >= timezone.now() - leeway:
        return  # Renovación simultánea legítima (p. ej., dos pestañas): solo se rechaza.
    user_id = payload.get(api_settings.USER_ID_CLAIM)
    revoked = revoke_all_refresh_tokens(user_id)
    logger.warning("Reutilización de refresh token: sesiones cerradas para %s.", user_id)
    audit.record(
        None,
        AuditAction.SECURITY,
        target_type="accounts.user",
        target_id=str(user_id),
        target_repr=f"user {user_id}",
        changes={"event": "refresh_token_reuse", "revoked_sessions": revoked},
    )


def _load_refresh_token(raw_refresh: str) -> RefreshToken:
    try:
        return RefreshToken(raw_refresh)
    except TokenError as exc:
        _handle_possible_reuse(raw_refresh)
        raise InvalidToken(str(exc)) from exc
