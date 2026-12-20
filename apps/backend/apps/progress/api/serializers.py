from typing import Any

from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from apps.learning.api.serializers import LearningItemSummarySerializer, StructureRefSerializer

from ..models import MasteryLevel, ProgressStatus

NOT_STARTED = "NOT_STARTED"
STATUS_CHOICES = [(NOT_STARTED, "Not started"), *ProgressStatus.choices]


class ProgressSerializer(serializers.Serializer):
    """Progreso de una actividad. ``item`` es null si la actividad ya no está publicada."""

    item = serializers.SerializerMethodField()
    status = serializers.ChoiceField(choices=STATUS_CHOICES)
    position = serializers.IntegerField(help_text="Paso actual (0 = el primero).")
    completed_steps = serializers.ListField(child=serializers.IntegerField())
    step_count = serializers.SerializerMethodField()
    completion_count = serializers.IntegerField()
    item_version = serializers.IntegerField(allow_null=True)
    outdated = serializers.SerializerMethodField(
        help_text="Se publicó una versión nueva desde la que siguió el usuario."
    )
    started_at = serializers.DateTimeField(allow_null=True)
    completed_at = serializers.DateTimeField(allow_null=True)
    last_activity_at = serializers.DateTimeField(allow_null=True)

    @staticmethod
    def _published(entry: Any):
        return getattr(entry.item, "published", None) if entry.item_id else None

    @extend_schema_field(LearningItemSummarySerializer(allow_null=True))
    def get_item(self, entry: Any) -> dict[str, Any] | None:
        published = self._published(entry)
        return LearningItemSummarySerializer(published).data if published else None

    @extend_schema_field(serializers.IntegerField(allow_null=True))
    def get_step_count(self, entry: Any) -> int | None:
        published = self._published(entry)
        return published.step_count if published else None

    @extend_schema_field(serializers.BooleanField())
    def get_outdated(self, entry: Any) -> bool:
        published = self._published(entry)
        return bool(published and entry.item_version and published.version != entry.item_version)


class NotStarted:
    """Progreso vacío de una actividad que el usuario aún no ha empezado."""

    status = NOT_STARTED
    position = 0
    completed_steps: list[int] = []
    completion_count = 0
    item_version = None
    started_at = completed_at = last_activity_at = None

    def __init__(self, item: Any):
        self.item = item
        self.item_id = item.pk


class StepSerializer(serializers.Serializer):
    position = serializers.IntegerField(min_value=0, help_text="Paso que el usuario ha visto.")


class KindTotalsSerializer(serializers.Serializer):
    available = serializers.IntegerField()
    in_progress = serializers.IntegerField()
    completed = serializers.IntegerField()


class TotalsSerializer(serializers.Serializer):
    LESSON = KindTotalsSerializer()
    TOUR = KindTotalsSerializer()
    DISSECTION = KindTotalsSerializer()


class StructureTotalsSerializer(serializers.Serializer):
    seen = serializers.IntegerField()
    studied = serializers.IntegerField()
    mastered = serializers.IntegerField()


REASONS = [
    ("SAME_REGION", "Same region as your last activity"),
    ("RELATED_STRUCTURES", "Shares structures you have studied"),
    ("NEW", "Not started yet"),
]


class RecommendationSerializer(serializers.Serializer):
    item = LearningItemSummarySerializer()
    reason = serializers.ChoiceField(choices=REASONS)


class DashboardSerializer(serializers.Serializer):
    totals = TotalsSerializer()
    structures = StructureTotalsSerializer()
    recent = ProgressSerializer(many=True)
    recommendations = serializers.SerializerMethodField()

    def get_fields(self) -> dict:
        # «continue» es palabra reservada de Python: el campo se declara aquí.
        return {"continue": ProgressSerializer(many=True), **super().get_fields()}

    @extend_schema_field(RecommendationSerializer(many=True))
    def get_recommendations(self, data: dict[str, Any]) -> list[dict[str, Any]]:
        return RecommendationSerializer(
            [{"item": item, "reason": reason} for item, reason in data["recommendations"]],
            many=True,
        ).data


class StructureProgressSerializer(serializers.Serializer):
    structure = serializers.SerializerMethodField()
    level = serializers.ChoiceField(choices=MasteryLevel.choices)
    times_studied = serializers.IntegerField()
    first_seen_at = serializers.DateTimeField()
    last_seen_at = serializers.DateTimeField()
    studied_at = serializers.DateTimeField(allow_null=True)
    times_assessed = serializers.IntegerField()
    times_correct = serializers.IntegerField()
    correct_streak = serializers.IntegerField()
    last_assessed_at = serializers.DateTimeField(allow_null=True)
    mastered_at = serializers.DateTimeField(allow_null=True)

    @extend_schema_field(StructureRefSerializer)
    def get_structure(self, mastery: Any) -> dict[str, Any]:
        published = getattr(mastery.structure, "published", None)
        return {
            "id": str(mastery.structure_id),
            "code": published.code if published else "",
            "name": {"es": published.name_es, "en": published.name_en}
            if published
            else {"es": "", "en": ""},
        }
