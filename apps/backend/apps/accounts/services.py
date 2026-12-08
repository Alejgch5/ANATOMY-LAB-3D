"""Casos de uso de cuentas. La lógica de negocio vive aquí, no en las vistas."""

from django.contrib.auth import authenticate
from django.contrib.auth.signals import user_logged_in
from django.db import IntegrityError, transaction
from django.http import HttpRequest
from django.utils.translation import gettext_lazy as _
from rest_framework import exceptions

from .models import Role, User, UserRole
from .roles import DEFAULT_SIGNUP_ROLE, RoleCode


class EmailAlreadyRegisteredError(Exception):
    """Ya existe una cuenta con ese correo (comparación sin distinguir mayúsculas)."""


@transaction.atomic
def register_user(*, email: str, password: str, first_name: str, last_name: str) -> User:
    """Crea una cuenta con el rol inicial de estudiante."""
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
