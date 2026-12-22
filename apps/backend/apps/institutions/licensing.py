"""La licencia Institution en los casos de uso (ADR 0050).

Sin licencia vigente, la institución queda en solo lectura: se ve todo y se puede limpiar
(quitar personas, anular invitaciones, salir de un curso), pero no crear ni avanzar.
"""

from typing import Any

from django.db import transaction
from django.utils.translation import gettext_lazy as _

from apps.subscriptions.entitlements import active_license
from apps.subscriptions.models import InstitutionLicense

from .choices import InstitutionRole
from .errors import ConflictError, ForbiddenError
from .models import Institution, Membership


def require_license(institution: Institution) -> InstitutionLicense:
    license_ = active_license(institution)
    if license_ is None:
        raise ForbiddenError(
            "license_required",
            _(
                "The institution does not have a current Institution license: it is read-only "
                "until it is renewed."
            ),
        )
    return license_


def seat_usage(institution: Institution) -> dict[str, int]:
    return {
        role: Membership.objects.filter(institution=institution, role=role).count()
        for role in (InstitutionRole.STUDENT, InstitutionRole.TEACHER)
    }


def check_seat(institution: Institution, user: Any, role: str) -> None:
    """Comprueba que queda plaza para dar ``role`` a ``user`` (si aún no lo tiene)."""
    license_ = require_license(institution)
    limit = {
        InstitutionRole.STUDENT: license_.max_students,
        InstitutionRole.TEACHER: license_.max_teachers,
    }.get(role)
    if limit is None:
        return
    if Membership.objects.filter(institution=institution, user=user, role=role).exists():
        return
    # Las altas simultáneas se hacen de una en una: sin el bloqueo, dos podrían pasar a la vez
    # el recuento y superar el límite de plazas.
    if transaction.get_connection().in_atomic_block:
        InstitutionLicense.objects.select_for_update().filter(pk=license_.pk).first()
    used = Membership.objects.filter(institution=institution, role=role).count()
    if used >= limit:
        raise ConflictError(
            "seats_exhausted",
            _("The institution has no free seats for this role: its license is full."),
        )
