"""Permisos de la API basados en roles. La autorización se decide en el backend."""

from django.utils.translation import gettext_lazy as _
from rest_framework.permissions import BasePermission
from rest_framework.request import Request
from rest_framework.views import APIView

from .roles import RoleCode

CSRF_GUARD_HEADER = "X-Requested-With"
CSRF_GUARD_VALUE = "XMLHttpRequest"


class RequiresCsrfGuardHeader(BasePermission):
    """Exige la cabecera ``X-Requested-With: XMLHttpRequest``.

    Se aplica a los endpoints que leen o escriben la cookie del refresh token. Un
    formulario de otro sitio no puede enviar cabeceras personalizadas, y un script
    de otro origen necesitaría una autorización CORS que no se concede. Complementa
    a la cookie SameSite=Strict.
    """

    message = _("The X-Requested-With: XMLHttpRequest header is required.")

    def has_permission(self, request: Request, view: APIView) -> bool:
        return request.headers.get(CSRF_GUARD_HEADER) == CSRF_GUARD_VALUE


class HasRole(BasePermission):
    """Permite el acceso a usuarios autenticados con alguno de ``allowed_roles``."""

    allowed_roles: tuple[str, ...] = ()

    def has_permission(self, request: Request, view: APIView) -> bool:
        user = request.user
        return bool(user and user.is_authenticated and user.has_role(*self.allowed_roles))


def require_roles(*codes: RoleCode) -> type[HasRole]:
    """Crea una clase de permiso que exige alguno de los roles indicados.

    Ejemplo: ``permission_classes = [require_roles(RoleCode.ANATOMY_EDITOR)]``.
    SYSTEM_ADMIN y los superusuarios siempre tienen acceso.
    """
    allowed = tuple(dict.fromkeys([*codes, RoleCode.SYSTEM_ADMIN]))
    name = "HasRole_" + "_".join(code.value if hasattr(code, "value") else code for code in allowed)
    return type(name, (HasRole,), {"allowed_roles": allowed})


IsSystemAdmin = require_roles(RoleCode.SYSTEM_ADMIN)
IsAnatomyEditor = require_roles(RoleCode.ANATOMY_EDITOR)
IsTeacher = require_roles(RoleCode.TEACHER)
IsInstitutionAdmin = require_roles(RoleCode.INSTITUTION_ADMIN)
