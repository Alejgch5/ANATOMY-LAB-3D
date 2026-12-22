"""Serializadores de la API pública de aprendizaje (leen las instantáneas publicadas)."""

from typing import Any

from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from apps.anatomy.api.serializers import (
    AcademicReviewStateSerializer,
    BilingualTextSerializer,
    SourceReferenceSerializer,
    academic_review,
)
from apps.assets.choices import FileFormat, LevelOfDetail
from apps.assets.models import asset_file_url

from ..choices import CameraView, LearningAccess, LearningKind, LearningLevel
from ..models import PublishedLearningItem
from ..scenes import ISOLATION_MODES, LABEL_MODES


class StructureRefSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    code = serializers.CharField()
    name = BilingualTextSerializer()


class RegionRefSerializer(serializers.Serializer):
    code = serializers.CharField()
    name = BilingualTextSerializer()


class AssetRefSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    title = serializers.CharField()


class IsolationSerializer(serializers.Serializer):
    ids = serializers.ListField(child=serializers.UUIDField())
    mode = serializers.ChoiceField(choices=[(mode, mode) for mode in ISOLATION_MODES])


class SceneSerializer(serializers.Serializer):
    """Escena del visor (ADR 0030). Las claves ausentes no cambian nada."""

    view = serializers.ChoiceField(choices=CameraView.choices, required=False)
    focus = serializers.ListField(child=serializers.UUIDField(), required=False)
    select = serializers.ListField(child=serializers.UUIDField(), required=False)
    hide = serializers.ListField(child=serializers.UUIDField(), required=False)
    isolate = IsolationSerializer(required=False)
    dissection_level = serializers.IntegerField(required=False)
    labels = serializers.ChoiceField(choices=[(mode, mode) for mode in LABEL_MODES], required=False)


class ImageFileSerializer(serializers.Serializer):
    lod = serializers.ChoiceField(choices=LevelOfDetail.choices)
    format = serializers.ChoiceField(choices=FileFormat.choices)
    url = serializers.SerializerMethodField()
    size_bytes = serializers.IntegerField(allow_null=True)

    @extend_schema_field(serializers.CharField(allow_null=True))
    def get_url(self, obj: dict[str, Any]) -> str | None:
        return asset_file_url(obj["storage_key"])


class ImageAttributionSerializer(serializers.Serializer):
    license = serializers.CharField()
    license_url = serializers.CharField(allow_blank=True)
    attribution = serializers.CharField()


class LessonImageSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    title = serializers.CharField()
    alt_text = BilingualTextSerializer()
    caption = BilingualTextSerializer()
    files = ImageFileSerializer(many=True)
    attribution = ImageAttributionSerializer()
    is_fictitious = serializers.BooleanField()


class LearningStepSerializer(serializers.Serializer):
    """Paso de una actividad: sección de lección, parada de recorrido o paso de disección."""

    title = BilingualTextSerializer()
    body = BilingualTextSerializer()
    scene = SceneSerializer(allow_null=True)
    image = LessonImageSerializer(required=False, allow_null=True, help_text="Lecciones.")
    structure = StructureRefSerializer(
        required=False, allow_null=True, help_text="Recorridos: estructura de la parada."
    )
    remove = StructureRefSerializer(
        many=True, required=False, help_text="Disecciones: estructuras retiradas en el paso."
    )
    identify = StructureRefSerializer(
        many=True, required=False, help_text="Disecciones: estructuras que hay que identificar."
    )

    def to_representation(self, instance: dict[str, Any]) -> dict[str, Any]:
        # Cada tipo solo lleva sus claves: DRF devolvería null en las ausentes que admiten null.
        data = super().to_representation(instance)
        return {key: value for key, value in data.items() if key in instance}


class LearningCitationSerializer(SourceReferenceSerializer):
    locator = serializers.CharField(allow_blank=True)


class ObjectivesSerializer(serializers.Serializer):
    es = serializers.ListField(child=serializers.CharField())
    en = serializers.ListField(child=serializers.CharField())


class CaseOptionSerializer(serializers.Serializer):
    id = serializers.CharField()
    text = BilingualTextSerializer()


class CaseQuestionSerializer(serializers.Serializer):
    """Pregunta de un caso clínico sin la respuesta ni la explicación: se revelan al
    resolverlo en el laboratorio de evaluación (ADR 0040)."""

    prompt = BilingualTextSerializer()
    options = CaseOptionSerializer(many=True)
    structure = StructureRefSerializer(allow_null=True)


def is_locked(obj: PublishedLearningItem, context: dict[str, Any]) -> bool:
    """Actividad Plus sin el plan Plus: se devuelve como muestra (ADR 0048).

    La vista pone en ``context["plus"]`` si la persona tiene Plus (los paquetes sin conexión,
    que son públicos, nunca).
    """
    return obj.access == LearningAccess.PLUS and not context.get("plus", False)


class LearningItemSummarySerializer(serializers.Serializer):
    id = serializers.UUIDField(source="item_id")
    kind = serializers.ChoiceField(choices=LearningKind.choices)
    slug = serializers.SlugField()
    version = serializers.IntegerField()
    title = serializers.SerializerMethodField()
    summary = serializers.SerializerMethodField()
    level = serializers.ChoiceField(choices=LearningLevel.choices)
    estimated_minutes = serializers.IntegerField()
    region = serializers.SerializerMethodField()
    asset = serializers.SerializerMethodField()
    structures = serializers.SerializerMethodField()
    step_count = serializers.IntegerField()
    is_fictitious = serializers.BooleanField()
    academic_review = serializers.SerializerMethodField()
    published_at = serializers.DateTimeField()
    access = serializers.ChoiceField(
        choices=LearningAccess.choices, help_text="FREE, o PLUS (contenido del plan Plus)."
    )
    locked = serializers.SerializerMethodField(
        help_text="Plus sin el plan: muestra sin pasos, preguntas, presentación ni objetivos."
    )

    @extend_schema_field(serializers.BooleanField())
    def get_locked(self, obj: PublishedLearningItem) -> bool:
        return is_locked(obj, self.context)

    @extend_schema_field(BilingualTextSerializer)
    def get_title(self, obj: PublishedLearningItem) -> dict[str, str]:
        return obj.data["title"]

    @extend_schema_field(BilingualTextSerializer)
    def get_summary(self, obj: PublishedLearningItem) -> dict[str, str]:
        return obj.data["summary"]

    @extend_schema_field(RegionRefSerializer(allow_null=True))
    def get_region(self, obj: PublishedLearningItem) -> dict[str, Any] | None:
        return obj.data["region"]

    @extend_schema_field(AssetRefSerializer(allow_null=True))
    def get_asset(self, obj: PublishedLearningItem) -> dict[str, Any] | None:
        return obj.data["asset"]

    @extend_schema_field(StructureRefSerializer(many=True))
    def get_structures(self, obj: PublishedLearningItem) -> list[dict[str, Any]]:
        return obj.data["structures"]

    @extend_schema_field(AcademicReviewStateSerializer)
    def get_academic_review(self, obj: PublishedLearningItem) -> dict[str, Any]:
        return academic_review(obj)


class LearningItemDetailSerializer(LearningItemSummarySerializer):
    objectives = serializers.SerializerMethodField(help_text="Lecciones.")
    presentation = serializers.SerializerMethodField(help_text="Casos clínicos.")
    questions = serializers.SerializerMethodField(help_text="Casos clínicos (sin respuestas).")
    steps = serializers.SerializerMethodField()
    citations = serializers.SerializerMethodField()

    @extend_schema_field(BilingualTextSerializer(allow_null=True))
    def get_presentation(self, obj: PublishedLearningItem) -> dict[str, str] | None:
        return None if is_locked(obj, self.context) else obj.data.get("presentation")

    @extend_schema_field(CaseQuestionSerializer(many=True))
    def get_questions(self, obj: PublishedLearningItem) -> list[dict[str, Any]]:
        if is_locked(obj, self.context):
            return []
        return CaseQuestionSerializer(obj.data.get("questions", []), many=True).data

    @extend_schema_field(ObjectivesSerializer(allow_null=True))
    def get_objectives(self, obj: PublishedLearningItem) -> dict[str, list[str]] | None:
        return None if is_locked(obj, self.context) else obj.data.get("objectives")

    @extend_schema_field(LearningStepSerializer(many=True))
    def get_steps(self, obj: PublishedLearningItem) -> list[dict[str, Any]]:
        if is_locked(obj, self.context):
            return []
        return LearningStepSerializer(obj.data["steps"], many=True).data

    @extend_schema_field(LearningCitationSerializer(many=True))
    def get_citations(self, obj: PublishedLearningItem) -> list[dict[str, Any]]:
        return obj.data["citations"]
