"""Tokens de los enlaces que se envían por correo (ADR 0028).

- Verificación del correo: objeto firmado con ``django.core.signing`` (sal propia), con
  fecha y ligado a la dirección: si el correo cambia, el enlace deja de valer. Caduca a los
  ``ACCOUNT_EMAIL_VERIFICATION_MAX_AGE`` segundos.
- Restablecimiento de la contraseña: ``PasswordResetTokenGenerator`` de Django, que liga el
  token a la contraseña, al último inicio de sesión y al correo. Es de un solo uso (cambiar
  la contraseña lo invalida) y caduca a los ``PASSWORD_RESET_TIMEOUT`` segundos. El enlace
  lleva el identificador del usuario y el token, separados por un punto.

Ningún error revela si la cuenta existe: todos se rechazan con :class:`InvalidAccountTokenError`.
"""

import uuid

from django.conf import settings
from django.contrib.auth.tokens import default_token_generator
from django.core import signing
from django.utils.encoding import force_bytes, force_str
from django.utils.http import urlsafe_base64_decode, urlsafe_base64_encode

from .models import User

VERIFICATION_SALT = "accounts.email-verification"


class InvalidAccountTokenError(Exception):
    """El enlace no es válido, ha caducado o ya se usó."""


def make_verification_token(user: User) -> str:
    return signing.dumps({"u": str(user.pk), "e": user.email}, salt=VERIFICATION_SALT)


def user_from_verification_token(token: str) -> User:
    try:
        data = signing.loads(
            token, salt=VERIFICATION_SALT, max_age=settings.ACCOUNT_EMAIL_VERIFICATION_MAX_AGE
        )
        user = User.objects.get(pk=uuid.UUID(str(data["u"])), is_active=True)
    except (signing.BadSignature, KeyError, TypeError, ValueError, User.DoesNotExist) as exc:
        raise InvalidAccountTokenError from exc
    if user.email != data.get("e"):
        raise InvalidAccountTokenError
    return user


def make_password_reset_token(user: User) -> str:
    uid = urlsafe_base64_encode(force_bytes(user.pk))
    return f"{uid}.{default_token_generator.make_token(user)}"


def user_from_password_reset_token(token: str) -> User:
    uid, _separator, secret = token.partition(".")
    try:
        user = User.objects.get(pk=uuid.UUID(force_str(urlsafe_base64_decode(uid))), is_active=True)
    except (TypeError, ValueError, OverflowError, User.DoesNotExist) as exc:
        raise InvalidAccountTokenError from exc
    if not secret or not default_token_generator.check_token(user, secret):
        raise InvalidAccountTokenError
    return user
