"""Permisos de los planes: la única fuente de «¿tiene esta persona esta función?» (ADR 0048).

La usan la API y los casos de uso de las demás aplicaciones; la web y la app reciben el
resultado y solo lo muestran.
"""

from dataclasses import dataclass, field
from datetime import date, datetime
from typing import Any

from django.db.models import Q
from django.utils import timezone

from apps.accounts.roles import RoleCode

from .choices import OPEN_STATUSES, Plan, PlanSource
from .models import InstitutionLicense, Subscription
from .plans import FREE_FEATURES, INSTITUTION_FEATURES, PLUS_FEATURES

STAFF_ROLES = (RoleCode.SYSTEM_ADMIN, RoleCode.ANATOMY_EDITOR, RoleCode.ACADEMIC_REVIEWER)
_CACHE_ATTRIBUTE = "_plan_state_cache"


@dataclass(frozen=True)
class PlanState:
    plan: str = Plan.FREE
    source: str = PlanSource.NONE
    subscription: Subscription | None = None
    # Instituciones cuya licencia vigente incluye Plus para sus miembros.
    institutions: tuple[Any, ...] = ()
    features: frozenset[str] = field(default_factory=lambda: FREE_FEATURES)

    @property
    def has_plus(self) -> bool:
        return self.plan == Plan.PLUS


def _current_license_filter(today: date) -> Q:
    return Q(suspended=False, starts_on__lte=today) & (
        Q(ends_on__isnull=True) | Q(ends_on__gte=today)
    )


def active_license(institution: Any, today: date | None = None) -> InstitutionLicense | None:
    """La licencia vigente de la institución (la que empezó más tarde), o None."""
    if institution is None or not institution.is_active:
        return None
    today = today or timezone.localdate()
    return (
        InstitutionLicense.objects.filter(institution=institution)
        .filter(_current_license_filter(today))
        .order_by("-starts_on", "-created_at")
        .first()
    )


def current_subscription(user: Any, now: datetime | None = None) -> Subscription | None:
    """La suscripción abierta de la persona, si todavía le da acceso."""
    if not (user and user.is_authenticated):
        return None
    subscription = Subscription.objects.filter(user=user, status__in=OPEN_STATUSES).first()
    if subscription and subscription.grants_access(now):
        return subscription
    return None


def plus_institutions(user: Any, today: date | None = None) -> tuple[Any, ...]:
    from apps.institutions.models import Institution

    if not (user and user.is_authenticated):
        return ()
    today = today or timezone.localdate()
    licensed = InstitutionLicense.objects.filter(includes_plus=True).filter(
        _current_license_filter(today)
    )
    return tuple(
        Institution.objects.filter(
            is_active=True,
            memberships__user=user,
            licenses__in=licensed,
        )
        .distinct()
        .order_by("name")
    )


def plan_state(user: Any, now: datetime | None = None) -> PlanState:
    """Plan efectivo de la persona. Se calcula una vez por objeto de usuario (por petición)."""
    if not (user and user.is_authenticated):
        return PlanState()
    cached = getattr(user, _CACHE_ATTRIBUTE, None)
    if cached is not None and now is None:
        return cached
    plus = FREE_FEATURES | PLUS_FEATURES
    subscription = current_subscription(user, now)
    institutions = plus_institutions(user, timezone.localdate(now) if now else None)
    if subscription is not None:
        source = PlanSource.MANUAL if subscription.provider == "manual" else PlanSource.SUBSCRIPTION
        state = PlanState(Plan.PLUS, source, subscription, institutions, plus)
    elif institutions:
        state = PlanState(Plan.PLUS, PlanSource.INSTITUTION, None, institutions, plus)
    elif user.has_role(*STAFF_ROLES):
        state = PlanState(Plan.PLUS, PlanSource.STAFF, None, (), plus)
    else:
        state = PlanState()
    if now is None:
        setattr(user, _CACHE_ATTRIBUTE, state)
    return state


def forget_plan(user: Any) -> None:
    """Olvida el plan calculado (después de un pago o una cancelación en la misma petición)."""
    if user is not None and hasattr(user, _CACHE_ATTRIBUTE):
        delattr(user, _CACHE_ATTRIBUTE)


def has_feature(user: Any, feature: str) -> bool:
    if feature in FREE_FEATURES:
        return True
    if feature in PLUS_FEATURES:
        return plan_state(user).has_plus
    return False


def has_plus(user: Any) -> bool:
    return plan_state(user).has_plus


def institution_has_feature(institution: Any, feature: str) -> bool:
    return feature in INSTITUTION_FEATURES and active_license(institution) is not None
