"""Modelos de cuentas: usuarios, roles y asignaciones de roles."""

import uuid
from typing import Any, ClassVar

from django.contrib.auth.models import AbstractUser
from django.db import models
from django.db.models.functions import Lower
from django.utils import timezone
from django.utils.functional import cached_property
from django.utils.translation import gettext_lazy as _

from .managers import UserManager
from .roles import RoleCode


class Role(models.Model):
    """Rol de plataforma. Las filas se crean en la migración 0002_seed_roles."""

    code = models.CharField(_("code"), primary_key=True, max_length=32, choices=RoleCode.choices)
    description = models.TextField(_("description"), blank=True)

    class Meta:
        db_table = "roles"
        ordering = ["code"]
        verbose_name = _("role")
        verbose_name_plural = _("roles")

    def __str__(self) -> str:
        return str(self.get_code_display())


class User(AbstractUser):
    """Usuario de la plataforma. Se identifica por correo electrónico."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    username = None  # type: ignore[assignment]
    email = models.EmailField(_("email address"), unique=True)
    roles = models.ManyToManyField(
        Role,
        through="UserRole",
        through_fields=("user", "role"),
        related_name="users",
        blank=True,
        verbose_name=_("roles"),
    )

    USERNAME_FIELD = "email"
    REQUIRED_FIELDS: ClassVar[list[str]] = ["first_name", "last_name"]

    objects = UserManager()  # type: ignore[misc]

    class Meta:
        db_table = "users"
        ordering = ["email"]
        verbose_name = _("user")
        verbose_name_plural = _("users")
        constraints = [
            # Defensa adicional: impide duplicados que solo difieren en mayúsculas.
            models.UniqueConstraint(Lower("email"), name="users_email_ci_unique"),
        ]

    def __str__(self) -> str:
        return self.email

    def clean(self) -> None:
        super().clean()
        self.email = UserManager.normalize_email(self.email)

    def save(self, *args: Any, **kwargs: Any) -> None:
        self.email = UserManager.normalize_email(self.email)
        super().save(*args, **kwargs)

    @cached_property
    def role_codes(self) -> frozenset[str]:
        """Códigos de los roles asignados (una consulta por instancia)."""
        return frozenset(self.roles.values_list("code", flat=True))

    def has_role(self, *codes: str) -> bool:
        """True si el usuario tiene alguno de los roles indicados.

        Los superusuarios de Django se consideran poseedores de todos los roles.
        """
        if self.is_superuser:
            return True
        return not self.role_codes.isdisjoint(codes)

    def refresh_role_cache(self) -> None:
        self.__dict__.pop("role_codes", None)


class UserRole(models.Model):
    """Asignación de un rol de plataforma a un usuario (tabla user_roles)."""

    user = models.ForeignKey(
        User, on_delete=models.CASCADE, related_name="role_assignments", verbose_name=_("user")
    )
    role = models.ForeignKey(
        Role, on_delete=models.PROTECT, related_name="assignments", verbose_name=_("role")
    )
    granted_at = models.DateTimeField(_("granted at"), default=timezone.now)
    granted_by = models.ForeignKey(
        User,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
        verbose_name=_("granted by"),
    )

    class Meta:
        db_table = "user_roles"
        ordering = ["user_id", "role_id"]
        verbose_name = _("role assignment")
        verbose_name_plural = _("role assignments")
        constraints = [
            models.UniqueConstraint(fields=["user", "role"], name="user_roles_user_role_unique"),
        ]

    def __str__(self) -> str:
        return f"{self.user} → {self.role}"
