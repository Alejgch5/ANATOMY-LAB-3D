"""Serializadores de /api/v1/billing/ (ADR 0048, 0049 y 0050)."""

from typing import Any

from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from ..choices import CheckoutStatus, Plan, PlanSource, SubscriptionStatus
from ..plans import COMING_SOON, PLAN_FEATURES, SELF_SERVICE_PLANS, Feature


class PlanFeatureSerializer(serializers.Serializer):
    code = serializers.ChoiceField(choices=Feature.choices)
    available = serializers.BooleanField(help_text="False: anunciada como «próximamente».")


class PlanSerializer(serializers.Serializer):
    code = serializers.ChoiceField(choices=Plan.choices)
    audience = serializers.ChoiceField(
        choices=[("INDIVIDUAL", "INDIVIDUAL"), ("INSTITUTION", "INSTITUTION")]
    )
    self_service = serializers.BooleanField(
        help_text="Se contrata en la web (Institution, por contrato)."
    )
    purchasable = serializers.BooleanField(help_text="Ahora mismo se puede pagar en la web.")
    price = serializers.JSONField(
        allow_null=True, help_text="Siempre null: los precios no están fijados (sección 13)."
    )
    features = PlanFeatureSerializer(many=True)


class BillingStatusSerializer(serializers.Serializer):
    enabled = serializers.BooleanField()
    provider = serializers.CharField(allow_blank=True)
    simulated = serializers.BooleanField()


class PlansSerializer(serializers.Serializer):
    billing = BillingStatusSerializer()
    plans = PlanSerializer(many=True)


def plans_payload(available: bool, provider: str, simulated: bool) -> dict[str, Any]:
    return {
        "billing": {"enabled": available, "provider": provider, "simulated": simulated},
        "plans": [
            {
                "code": plan,
                "audience": "INSTITUTION" if plan == Plan.INSTITUTION else "INDIVIDUAL",
                "self_service": plan in SELF_SERVICE_PLANS or plan == Plan.FREE,
                "purchasable": available and plan in SELF_SERVICE_PLANS,
                "price": None,
                "features": [
                    {"code": feature, "available": feature not in COMING_SOON}
                    for feature in features
                ],
            }
            for plan, features in PLAN_FEATURES.items()
        ],
    }


class SubscriptionSerializer(serializers.Serializer):
    plan = serializers.ChoiceField(choices=Plan.choices)
    provider = serializers.CharField()
    status = serializers.ChoiceField(choices=SubscriptionStatus.choices)
    current_period_end = serializers.DateTimeField(allow_null=True)
    access_until = serializers.SerializerMethodField()
    cancel_at_period_end = serializers.BooleanField()
    created_at = serializers.DateTimeField()

    @extend_schema_field(serializers.DateTimeField(allow_null=True))
    def get_access_until(self, subscription: Any) -> Any:
        until = subscription.access_until()
        return serializers.DateTimeField().to_representation(until) if until else None


class LicenseSummarySerializer(serializers.Serializer):
    starts_on = serializers.DateField()
    ends_on = serializers.DateField(allow_null=True)
    includes_plus = serializers.BooleanField()


class PlusInstitutionSerializer(serializers.Serializer):
    id = serializers.UUIDField(source="institution.pk")
    name = serializers.CharField(source="institution.name")
    license = LicenseSummarySerializer(allow_null=True)


class MyPlanSerializer(serializers.Serializer):
    plan = serializers.ChoiceField(choices=Plan.choices, help_text="FREE o PLUS.")
    source = serializers.ChoiceField(choices=PlanSource.choices)
    features = serializers.ListField(child=serializers.ChoiceField(choices=Feature.choices))
    subscription = SubscriptionSerializer(allow_null=True)
    institutions = PlusInstitutionSerializer(many=True)
    billing_available = serializers.BooleanField()


class CheckoutRequestSerializer(serializers.Serializer):
    plan = serializers.ChoiceField(choices=Plan.choices)


class CheckoutSessionSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    plan = serializers.ChoiceField(choices=Plan.choices)
    provider = serializers.CharField()
    status = serializers.ChoiceField(choices=CheckoutStatus.choices)
    url = serializers.CharField()
    expires_at = serializers.DateTimeField()


class SimulatedOutcomeSerializer(serializers.Serializer):
    outcome = serializers.ChoiceField(
        choices=[("paid", "paid"), ("declined", "declined"), ("canceled", "canceled")]
    )


class WebhookResultSerializer(serializers.Serializer):
    result = serializers.CharField()
