"""Sitio de administración de ANATOMY LAB 3D (herramienta editorial de la Fase 2).

El acceso se decide por los roles de la plataforma (ANATOMY_EDITOR, ACADEMIC_REVIEWER,
SYSTEM_ADMIN) y no
por ``is_staff``: los roles son la única fuente de verdad (ADR 0005 y ADR 0011).
"""

from django.contrib import admin
from django.contrib.admin.forms import AdminAuthenticationForm
from django.core.exceptions import ValidationError
from django.utils.translation import gettext_lazy as _

from apps.accounts.roles import RoleCode

# El revisor académico entra para revisar (solo lectura del contenido; ADR 0032).
ADMIN_SITE_ROLES = (RoleCode.ANATOMY_EDITOR, RoleCode.ACADEMIC_REVIEWER, RoleCode.SYSTEM_ADMIN)


def can_use_admin(user) -> bool:
    return bool(
        user
        and user.is_authenticated
        and user.is_active
        and (user.is_superuser or user.has_role(*ADMIN_SITE_ROLES))
    )


class RoleAwareAuthenticationForm(AdminAuthenticationForm):
    def confirm_login_allowed(self, user) -> None:
        if not can_use_admin(user):
            raise ValidationError(
                _("This account does not have access to the editorial administration."),
                code="invalid_login",
            )


class AnatomyLabAdminSite(admin.AdminSite):
    site_header = _("ANATOMY LAB 3D · Editorial administration")
    site_title = _("ANATOMY LAB 3D")
    index_title = _("Content and administration")
    login_form = RoleAwareAuthenticationForm

    def has_permission(self, request) -> bool:
        return can_use_admin(request.user)
