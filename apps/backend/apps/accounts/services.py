"""Casos de uso de cuentas. La lógica de negocio vive aquí, no en las vistas."""

from django.conf import settings
from django.contrib.auth import authenticate
from django.contrib.auth.password_validation import validate_password
from django.contrib.auth.signals import user_logged_in
from django.core.cache import cache
from django.db import IntegrityError, transaction
from django.http import HttpRequest
from django.utils import timezone
from django.utils.translation import gettext_lazy as _
from rest_framework import exceptions

from apps.core import audit
from apps.core.models import AuditAction

from .emails import AccountEmail
from .models import Role, User, UserRole
from .roles import DEFAULT_SIGNUP_ROLE, RoleCode
from .tokens import revoke_all_refresh_tokens
from .verification import user_from_password_reset_token, user_from_verification_token


class EmailAlreadyRegisteredError(Exception):
    """Ya existe una cuenta con ese correo (comparación sin distinguir mayúsculas)."""


class EmailAlreadyVerifiedError(Exception):
    """La cuenta ya tiene el correo verificado."""


@transaction.atomic
def register_user(
    *, email: str, password: str, first_name: str, last_name: str, language: str | None = None
) -> User:
    """Crea una cuenta con el rol inicial de estudiante y le envía el enlace de verificación."""
    normalized_email = User.objects.normalize_email(email)
    if User.objects.filter(email__iexact=normalized_email).exists():
        raise EmailAlreadyRegisteredError(normalized_email)
    try:
        user = User.objects.create_user(
            email=normalized_email,
            password=password,
            first_name=first_name.strip(),
            last_name=last_name.strip(),
        )
    except IntegrityError as exc:
        # Registro simultáneo con el mismo correo: lo detecta la restricción única.
        raise EmailAlreadyRegisteredError(normalized_email) from exc
    assign_role(user, DEFAULT_SIGNUP_ROLE)
    queue_account_email(AccountEmail.VERIFY_EMAIL, user, language)
    return user


def assign_role(user: User, code: RoleCode | str, *, granted_by: User | None = None) -> UserRole:
    """Asigna un rol de plataforma (idempotente)."""
    role = Role.objects.get(code=code)
    assignment, _created = UserRole.objects.get_or_create(
        user=user, role=role, defaults={"granted_by": granted_by}
    )
    user.refresh_role_cache()
    return assignment


def authenticate_user(request: HttpRequest | None, *, email: str, password: str) -> User:
    """Verifica credenciales. El mensaje de error no revela si el correo existe."""
    user = authenticate(request, email=User.objects.normalize_email(email), password=password)
    if user is None:
        raise exceptions.AuthenticationFailed(
            _("Invalid email or password."), code="invalid_credentials"
        )
    user_logged_in.send(sender=user.__class__, request=request, user=user)
    return user


# --- Correo: verificación y restablecimiento de la contraseña (ADR 0028) ---------------


def queue_account_email(kind: AccountEmail, user: User, language: str | None = None) -> bool:
    """Encola un correo de la cuenta al confirmar la transacción.

    Envía como máximo uno de cada tipo por cuenta y ``ACCOUNT_EMAIL_COOLDOWN`` segundos:
    devuelve False si se omite por esa espera. La respuesta de la API es la misma en ambos
    casos.
    """
    from .tasks import send_account_email  # Evita la importación circular con las tareas.

    if not cache.add(f"accounts:email:{kind}:{user.pk}", 1, settings.ACCOUNT_EMAIL_COOLDOWN):
        return False
    language = language or settings.LANGUAGE_CODE
    user_id = str(user.pk)
    transaction.on_commit(lambda: send_account_email.delay(str(kind), user_id, language))
    return True


def request_email_verification(user: User, language: str | None = None) -> bool:
    """Reenvía el enlace de verificación a una cuenta que aún no lo ha confirmado."""
    if user.email_verified:
        raise EmailAlreadyVerifiedError(user.email)
    return queue_account_email(AccountEmail.VERIFY_EMAIL, user, language)


@transaction.atomic
def verify_email(token: str) -> User:
    """Marca el correo como verificado. Es idempotente; lanza InvalidAccountTokenError."""
    user = user_from_verification_token(token)
    user = User.objects.select_for_update().get(pk=user.pk)
    if not user.email_verified:
        user.email_verified_at = timezone.now()
        user.save(update_fields=["email_verified_at"])
        audit.record(user, AuditAction.SECURITY, user, changes={"event": "email_verified"})
    return user


def request_password_reset(email: str, language: str | None = None) -> None:
    """Envía el enlace si existe una cuenta activa con ese correo. No revela si existe."""
    user = User.objects.filter(
        email__iexact=User.objects.normalize_email(email), is_active=True
    ).first()
    if user is not None:
        queue_account_email(AccountEmail.PASSWORD_RESET, user, language)


@transaction.atomic
def reset_password(token: str, new_password: str) -> User:
    """Cambia la contraseña con un enlace válido y cierra todas las sesiones.

    Lanza InvalidAccountTokenError o, si la contraseña no cumple las reglas,
    ``django.core.exceptions.ValidationError``. Usar el enlace demuestra el acceso al
    correo, así que también lo verifica.
    """
    user = user_from_password_reset_token(token)
    user = User.objects.select_for_update().get(pk=user.pk)
    validate_password(new_password, user=user)
    user.set_password(new_password)
    if not user.email_verified:
        user.email_verified_at = timezone.now()
    user.save(update_fields=["password", "email_verified_at"])
    closed = revoke_all_refresh_tokens(user.pk)
    audit.record(
        user, AuditAction.SECURITY, user, changes={"event": "password_reset", "sessions": closed}
    )
    return user
