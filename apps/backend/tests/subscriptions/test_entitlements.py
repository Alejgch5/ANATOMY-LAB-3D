"""Quién tiene cada función: suscripción, concesión, licencia o personal (ADR 0048)."""

from datetime import timedelta

import pytest
from django.contrib.auth.models import AnonymousUser
from django.utils import timezone

from apps.accounts.roles import RoleCode
from apps.accounts.services import assign_role
from apps.subscriptions.choices import Plan, PlanSource
from apps.subscriptions.entitlements import (
    active_license,
    forget_plan,
    has_feature,
    institution_has_feature,
    plan_state,
)
from apps.subscriptions.models import InstitutionLicense
from apps.subscriptions.plans import Feature
from tests.institutions.factories import make_campus, make_license, make_user
from tests.subscriptions.factories import grant_plus

pytestmark = pytest.mark.django_db


def test_anonymous_and_new_accounts_are_free(student) -> None:
    assert plan_state(AnonymousUser()).plan == Plan.FREE
    assert has_feature(AnonymousUser(), Feature.SEARCH) is True
    assert has_feature(AnonymousUser(), Feature.ADVANCED_STATISTICS) is False
    state = plan_state(student)
    assert (state.plan, state.source) == (Plan.FREE, PlanSource.NONE)
    assert has_feature(student, Feature.COURSES) is False  # las de Institution van por licencia


def test_manual_grants_with_and_without_end(student) -> None:
    grant_plus(student)
    assert plan_state(student).source == PlanSource.MANUAL
    assert has_feature(student, Feature.COMPLEMENTARY_CONTENT) is True
    # Las «próximamente» también se incluyen, aunque aún no bloqueen nada.
    assert has_feature(student, Feature.EXTENDED_TUTOR) is True

    other = make_user("vencida.ficticia@example.com")
    grant_plus(other, current_period_end=timezone.now() - timedelta(days=1))
    assert plan_state(other).plan == Plan.FREE


def test_members_of_a_licensed_institution_get_plus() -> None:
    campus = make_campus(licensed=False)
    teacher = campus.teacher
    assert plan_state(teacher).plan == Plan.FREE
    assert institution_has_feature(campus.institution, Feature.COURSES) is False

    license_ = make_license(campus.institution)
    forget_plan(teacher)
    state = plan_state(teacher)
    assert (state.plan, state.source) == (Plan.PLUS, PlanSource.INSTITUTION)
    assert state.institutions == (campus.institution,)
    assert institution_has_feature(campus.institution, Feature.COURSES) is True
    assert institution_has_feature(campus.institution, Feature.SEARCH) is False
    assert plan_state(campus.outsider).plan == Plan.FREE

    license_.includes_plus = False
    license_.save()
    forget_plan(teacher)
    assert plan_state(teacher).plan == Plan.FREE
    assert active_license(campus.institution) == license_  # sigue vigente para Institution


@pytest.mark.parametrize(
    "fields",
    [
        {"suspended": True},
        {"starts_on_delta": 3},
        {"ends_on_delta": -1},
    ],
)
def test_licenses_that_are_not_current(fields) -> None:
    campus = make_campus(licensed=False)
    today = timezone.localdate()
    data = {"starts_on": today - timedelta(days=10)}
    if "starts_on_delta" in fields:
        data["starts_on"] = today + timedelta(days=fields["starts_on_delta"])
    if "ends_on_delta" in fields:
        data["ends_on"] = today + timedelta(days=fields["ends_on_delta"])
    if "suspended" in fields:
        data["suspended"] = True
    license_ = InstitutionLicense.objects.create(institution=campus.institution, **data)
    assert license_.is_current() is False
    assert active_license(campus.institution) is None
    assert plan_state(campus.teacher).plan == Plan.FREE


def test_inactive_institutions_have_no_license() -> None:
    campus = make_campus()
    campus.institution.is_active = False
    campus.institution.save()
    assert active_license(campus.institution) is None
    assert active_license(None) is None


@pytest.mark.parametrize(
    "role", [RoleCode.SYSTEM_ADMIN, RoleCode.ANATOMY_EDITOR, RoleCode.ACADEMIC_REVIEWER]
)
def test_platform_staff_see_plus(role) -> None:
    user = make_user("personal.ficticio@example.com")
    assign_role(user, role)
    state = plan_state(user)
    assert (state.plan, state.source) == (Plan.PLUS, PlanSource.STAFF)


def test_the_plan_is_cached_per_user_object(student) -> None:
    assert plan_state(student).plan == Plan.FREE
    grant_plus(student)
    assert plan_state(student).plan == Plan.FREE  # calculado una vez por petición
    forget_plan(student)
    assert plan_state(student).plan == Plan.PLUS
    later = timezone.now() + timedelta(days=1)
    assert plan_state(student, now=later).plan == Plan.PLUS
