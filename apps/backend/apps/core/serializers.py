from rest_framework import serializers

from .health import HEALTH_STATUS_CHOICES


class CheckResultSerializer(serializers.Serializer):
    status = serializers.ChoiceField(choices=HEALTH_STATUS_CHOICES)
    latency_ms = serializers.FloatField()


class HealthChecksSerializer(serializers.Serializer):
    database = CheckResultSerializer()
    cache = CheckResultSerializer()


class HealthSerializer(serializers.Serializer):
    status = serializers.ChoiceField(choices=HEALTH_STATUS_CHOICES)
    service = serializers.CharField()
    version = serializers.CharField()
    timestamp = serializers.DateTimeField()
    checks = HealthChecksSerializer()
