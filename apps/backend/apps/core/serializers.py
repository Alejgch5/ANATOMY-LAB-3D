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


class LiveSerializer(serializers.Serializer):
    status = serializers.ChoiceField(choices=HEALTH_STATUS_CHOICES)
    version = serializers.CharField()


class SchedulerHealthSerializer(serializers.Serializer):
    status = serializers.ChoiceField(choices=HEALTH_STATUS_CHOICES)
    last_heartbeat = serializers.DateTimeField(
        allow_null=True, help_text="Último latido de las tareas periódicas (null: ninguno)."
    )
    age_seconds = serializers.FloatField(allow_null=True)
    max_age_seconds = serializers.IntegerField()
