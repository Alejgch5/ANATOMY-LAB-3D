"""Planes, pagos con el proveedor simulado y eventos firmados (ADR 0049). Todo es FICTICIO."""

import json
import time
import uuid
from datetime import timedelta

import pytest
from django.test import override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from apps.core.models import AuditLog
from apps.subscriptions import services
from apps.subscriptions.choices import CheckoutStatus, EventType, SubscriptionStatus
from apps.subscriptions.models import BillingCustomer, BillingEvent, CheckoutSession, Subscription
from apps.subscriptions.providers.base import ProviderEvent
from apps.subscriptions.providers.simulated import SIGNATURE_HEADER, SimulatedProvider
from apps.subscriptions.tasks import expire
from tests.institutions.factories import client_for, make_user
from tests.subscriptions.factories import grant_plus

pytestmark = pytest.mark.django_db

BILLING = "/api/v1/billing"
WEBHOOK = f"{BILLING}/webhooks/simulated/"


@pytest.fixture
def client(student) -> APIClient:
    return client_for(student)


def checkout(client: APIClient) -> dict:
    response = client.post(f"{BILLING}/checkout/", {"plan": "PLUS"}, format="json")
    assert response.status_code == 201, response.content
    return response.json()


def complete(client: APIClient, session_id: str, outcome: str = "paid"):
    return client.post(
        f"{BILLING}/simulated/checkout/{session_id}/complete/", {"outcome": outcome}, format="json"
    )


def send(event: ProviderEvent, *, timestamp: int | None = None, secret: str | None = None):
    provider = SimulatedProvider()
    body = provider.event_body(event)
    headers = provider.sign(body, timestamp)
    if secret is not None:
        with override_settings(BILLING_SIMULATED_WEBHOOK_SECRET=secret):
            headers = provider.sign(body, timestamp)
    return APIClient().post(
        WEBHOOK,
        body,
        content_type="application/json",
        **{"HTTP_" + SIGNATURE_HEADER.upper().replace("-", "_"): headers[SIGNATURE_HEADER]},
    )


def event(subscription: Subscription, kind: str, minutes: int = 0, **fields) -> ProviderEvent:
    return ProviderEvent(
        id=f"sim_evt_{uuid.uuid4().hex}",
        type=kind,
        occurred_at=timezone.now() + timedelta(minutes=minutes),
        subscription=subscription.provider_subscription_id,
        **fields,
    )


def paid(client: APIClient) -> Subscription:
    session = checkout(client)
    assert complete(client, session["id"]).json()["status"] == CheckoutStatus.COMPLETED
    return Subscription.objects.get()


# --- Catálogo ---------------------------------------------------------------------------------


def test_the_catalog_is_public_and_has_no_prices(bare_client) -> None:
    body = bare_client.get(f"{BILLING}/plans/").json()

    assert body["billing"] == {"enabled": True, "provider": "simulated", "simulated": True}
    plans = {plan["code"]: plan for plan in body["plans"]}
    assert list(plans) == ["FREE", "PLUS", "INSTITUTION"]
    assert all(plan["price"] is None for plan in plans.values())
    assert plans["PLUS"]["purchasable"] is True
    assert plans["INSTITUTION"]["self_service"] is False
    assert plans["INSTITUTION"]["purchasable"] is False
    features = {row["code"]: row["available"] for row in plans["PLUS"]["features"]}
    assert features["COMPLEMENTARY_CONTENT"] is True
    assert features["ADVANCED_STATISTICS"] is True
    assert features["EXTENDED_TUTOR"] is False  # próximamente: no bloquea nada


@override_settings(BILLING_ENABLED=False)
def test_without_billing_nothing_can_be_bought(client, bare_client) -> None:
    body = bare_client.get(f"{BILLING}/plans/").json()
    assert body["billing"] == {"enabled": False, "provider": "", "simulated": False}
    assert all(plan["purchasable"] is False for plan in body["plans"])
    response = client.post(f"{BILLING}/checkout/", {"plan": "PLUS"}, format="json")
    assert response.status_code == 503
    assert response.json()["code"] == "billing_unavailable"
    assert client.get(f"{BILLING}/me/").json()["billing_available"] is False


@override_settings(BILLING_PROVIDER="")
def test_without_a_provider_billing_is_unavailable(client) -> None:
    response = client.post(f"{BILLING}/checkout/", {"plan": "PLUS"}, format="json")
    assert response.json()["code"] == "billing_unavailable"


def test_my_plan_starts_free(client, bare_client) -> None:
    assert bare_client.get(f"{BILLING}/me/").status_code == 401
    body = client.get(f"{BILLING}/me/").json()
    assert body["plan"] == "FREE"
    assert body["source"] == "NONE"
    assert body["subscription"] is None
    assert body["institutions"] == []
    assert "ADVANCED_STATISTICS" not in body["features"]
    assert "SEARCH" in body["features"]


# --- Pago simulado ----------------------------------------------------------------------------


def test_a_simulated_payment_activates_plus(client, student) -> None:
    session = checkout(client)
    assert session["url"].endswith(f"/billing/simulated/{session['id']}")
    assert session["status"] == "OPEN"
    assert client.get(f"{BILLING}/simulated/checkout/{session['id']}/").json()["plan"] == "PLUS"

    result = complete(client, session["id"])

    assert result.status_code == 200
    assert result.json()["status"] == "COMPLETED"
    subscription = Subscription.objects.get(user=student)
    assert subscription.status == SubscriptionStatus.ACTIVE
    assert subscription.provider == "simulated"
    assert subscription.provider_subscription_id.startswith("sim_sub_")
    remaining = subscription.current_period_end - timezone.now()
    assert timedelta(days=29) < remaining <= timedelta(days=30)
    assert BillingCustomer.objects.get(user=student).provider_customer_id.startswith("sim_cus_")
    assert BillingEvent.objects.get().result == "applied"
    me = client.get(f"{BILLING}/me/").json()
    assert me["plan"] == "PLUS"
    assert me["source"] == "SUBSCRIPTION"
    assert me["subscription"]["status"] == "ACTIVE"
    assert "ADVANCED_STATISTICS" in me["features"]
    assert AuditLog.objects.filter(target_type="subscriptions.subscription").exists()
    # Ya tiene Plus: no se paga dos veces y el pago cerrado no se reabre.
    again = client.post(f"{BILLING}/checkout/", {"plan": "PLUS"}, format="json")
    assert again.json()["code"] == "already_subscribed"
    assert complete(client, session["id"]).json()["code"] == "checkout_closed"


@pytest.mark.parametrize(("outcome", "status"), [("declined", "FAILED"), ("canceled", "CANCELED")])
def test_declined_or_canceled_payments_change_nothing(client, outcome, status) -> None:
    session = checkout(client)
    assert complete(client, session["id"], outcome).json()["status"] == status
    assert not Subscription.objects.exists()
    assert client.get(f"{BILLING}/me/").json()["plan"] == "FREE"


def test_checkout_validation(client, api_client, student) -> None:
    assert client.post(f"{BILLING}/checkout/", {"plan": "INSTITUTION"}).json()["code"] == (
        "invalid_plan"
    )
    assert client.post(f"{BILLING}/checkout/", {"plan": "FREE"}).status_code == 400
    first = checkout(client)
    second = checkout(client)
    # Solo un pago abierto por persona: el anterior caduca.
    assert CheckoutSession.objects.get(pk=first["id"]).status == CheckoutStatus.EXPIRED
    assert complete(client, second["id"], "invented").status_code == 400
    assert complete(client, first["id"]).json()["code"] == "checkout_closed"


def test_simulated_pages_are_private_and_only_in_development(client, student) -> None:
    session = checkout(client)
    other = client_for(make_user("otra.persona@example.com"))
    assert other.get(f"{BILLING}/simulated/checkout/{session['id']}/").status_code == 404
    with override_settings(BILLING_SIMULATED_ALLOWED=False):
        assert client.get(f"{BILLING}/simulated/checkout/{session['id']}/").status_code == 404
    missing = uuid.uuid4()
    assert client.get(f"{BILLING}/simulated/checkout/{missing}/").status_code == 404


def test_cancel_and_resume_at_period_end(client, student) -> None:
    assert client.post(f"{BILLING}/subscription/cancel/").json()["code"] == "no_subscription"
    paid(client)

    canceled = client.post(f"{BILLING}/subscription/cancel/").json()
    assert canceled["subscription"]["cancel_at_period_end"] is True
    assert canceled["plan"] == "PLUS"  # sigue hasta el final del periodo
    resumed = client.post(f"{BILLING}/subscription/resume/").json()
    assert resumed["subscription"]["cancel_at_period_end"] is False


def test_manual_plus_is_not_canceled_from_the_web(client, student) -> None:
    grant_plus(student)
    body = client.get(f"{BILLING}/me/").json()
    assert body["source"] == "MANUAL"
    assert body["subscription"]["current_period_end"] is None
    assert client.post(f"{BILLING}/subscription/cancel/").json()["code"] == "manual_subscription"


# --- Eventos firmados -------------------------------------------------------------------------


def test_signed_events_update_the_subscription_once(client, student) -> None:
    subscription = paid(client)
    renewal = event(
        subscription,
        EventType.SUBSCRIPTION_UPDATED,
        minutes=1,
        status=SubscriptionStatus.ACTIVE,
        current_period_end=timezone.now() + timedelta(days=60),
        cancel_at_period_end=True,
    )

    assert send(renewal).json() == {"result": "applied"}
    assert send(renewal).json() == {"result": "duplicate"}
    subscription.refresh_from_db()
    assert subscription.cancel_at_period_end is True
    assert subscription.current_period_end > timezone.now() + timedelta(days=59)
    # Un evento más antiguo que el último aplicado no retrocede la suscripción.
    old = event(subscription, EventType.SUBSCRIPTION_UPDATED, minutes=-5, status="CANCELED")
    assert send(old).json() == {"result": "stale"}
    subscription.refresh_from_db()
    assert subscription.status == SubscriptionStatus.ACTIVE


def test_failed_payments_keep_access_with_grace_and_ending_removes_it(client, student) -> None:
    subscription = paid(client)
    assert send(event(subscription, EventType.PAYMENT_FAILED, minutes=1)).json() == {
        "result": "applied"
    }
    subscription.refresh_from_db()
    assert subscription.status == SubscriptionStatus.PAST_DUE
    assert subscription.access_until() == subscription.current_period_end + timedelta(days=7)
    assert client.get(f"{BILLING}/me/").json()["plan"] == "PLUS"

    send(event(subscription, EventType.SUBSCRIPTION_CANCELED, minutes=2))
    subscription.refresh_from_db()
    assert subscription.status == SubscriptionStatus.CANCELED
    assert subscription.ended_at is not None
    assert client.get(f"{BILLING}/me/").json()["plan"] == "FREE"


def test_events_must_be_signed_fresh_and_known(client) -> None:
    subscription = paid(client)
    update = event(subscription, EventType.SUBSCRIPTION_UPDATED, status="ACTIVE")
    assert send(update, secret="otro-secreto").json()["code"] == "invalid_event"
    assert send(update, timestamp=int(time.time()) - 3600).json()["code"] == "invalid_event"
    unsigned = APIClient().post(WEBHOOK, b"{}", content_type="application/json")
    assert unsigned.status_code == 400
    assert APIClient().post(f"{BILLING}/webhooks/otro/", b"{}").status_code == 404
    unknown = ProviderEvent(
        id="sim_evt_unknown",
        type=EventType.SUBSCRIPTION_UPDATED,
        occurred_at=timezone.now(),
        subscription="sim_sub_x",
    )
    assert send(unknown).json() == {"result": "unknown_subscription"}
    stray = ProviderEvent(
        id="sim_evt_stray",
        type=EventType.CHECKOUT_COMPLETED,
        occurred_at=timezone.now(),
        checkout_session=str(uuid.uuid4()),
    )
    assert send(stray).json() == {"result": "unknown_checkout"}


@pytest.mark.parametrize(
    "body",
    [
        b"no es json",
        json.dumps({"type": "INVENTADO", "id": "x"}).encode(),
        json.dumps({"type": "SUBSCRIPTION_UPDATED"}).encode(),
        json.dumps({"type": "SUBSCRIPTION_UPDATED", "id": "x", "status": "RARO"}).encode(),
        json.dumps({"type": "SUBSCRIPTION_UPDATED", "id": "x"}).encode(),
        json.dumps({"type": "SUBSCRIPTION_UPDATED", "id": "x", "occurred_at": "ayer"}).encode(),
    ],
)
def test_malformed_events_are_rejected(body) -> None:
    headers = SimulatedProvider().sign(body)
    response = APIClient().post(
        WEBHOOK,
        body,
        content_type="application/json",
        HTTP_X_SIMULATED_SIGNATURE=headers[SIGNATURE_HEADER],
    )
    assert response.status_code == 400


def test_a_second_paid_checkout_does_not_duplicate_the_subscription(client, student) -> None:
    first = checkout(client)
    session = CheckoutSession.objects.get(pk=first["id"])
    provider = SimulatedProvider()
    services.process_event("simulated", provider.checkout_event(session, "paid"))
    other = CheckoutSession.objects.create(
        user=student,
        plan="PLUS",
        provider="simulated",
        expires_at=timezone.now() + timedelta(hours=1),
    )
    result = services.process_event("simulated", provider.checkout_event(other, "paid"))
    assert result == "duplicate_subscription"
    assert Subscription.objects.filter(user=student).count() == 1


def test_paying_again_right_after_the_period_ends_gives_plus(client, student) -> None:
    # El periodo terminó, pero la tarea horaria todavía no cerró la suscripción: volver a pagar
    # no puede chocar con la regla de una sola suscripción abierta.
    old = paid(client)
    Subscription.objects.filter(pk=old.pk).update(
        current_period_end=timezone.now() - timedelta(minutes=5)
    )
    assert client.get(f"{BILLING}/me/").json()["plan"] == "FREE"

    renewed = complete(client, checkout(client)["id"]).json()
    assert renewed["status"] == CheckoutStatus.COMPLETED
    old.refresh_from_db()
    assert old.status == SubscriptionStatus.EXPIRED
    assert old.ended_at is not None
    current = Subscription.objects.get(user=student, status=SubscriptionStatus.ACTIVE)
    assert current.pk != old.pk
    assert client.get(f"{BILLING}/me/").json()["plan"] == "PLUS"


def test_reopening_a_second_subscription_is_recorded_not_applied(client, student) -> None:
    ended = paid(client)
    send(event(ended, EventType.SUBSCRIPTION_CANCELED, minutes=1))
    assert complete(client, checkout(client)["id"]).json()["status"] == CheckoutStatus.COMPLETED
    reopen = event(ended, EventType.SUBSCRIPTION_UPDATED, minutes=2, status="ACTIVE")

    assert send(reopen).json() == {"result": "duplicate_subscription"}
    ended.refresh_from_db()
    assert ended.status == SubscriptionStatus.CANCELED
    assert Subscription.objects.filter(user=student, status=SubscriptionStatus.ACTIVE).count() == 1
    assert BillingEvent.objects.get(event_id=reopen.id).result == "duplicate_subscription"


# --- Red de seguridad -------------------------------------------------------------------------


def test_expired_subscriptions_and_checkouts_are_closed(client, student) -> None:
    subscription = paid(client)
    session = checkout_session = CheckoutSession.objects.create(
        user=student,
        plan="PLUS",
        provider="simulated",
        expires_at=timezone.now() - timedelta(minutes=1),
    )
    later = timezone.now() + timedelta(days=31)

    assert services.expire_subscriptions(later) == 1
    subscription.refresh_from_db()
    assert subscription.status == SubscriptionStatus.EXPIRED
    checkout_session.refresh_from_db()
    assert session.pk == checkout_session.pk
    assert checkout_session.status == CheckoutStatus.EXPIRED
    assert expire() == 0  # la tarea periódica: ya no queda nada que cerrar
    assert client.get(f"{BILLING}/me/").json()["plan"] == "FREE"


def test_manual_plus_with_an_end_date_expires(student) -> None:
    grant_plus(student, days=1)
    assert services.expire_subscriptions(timezone.now() + timedelta(days=2)) == 1
