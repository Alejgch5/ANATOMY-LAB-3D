from typing import Any

from django.utils.translation import gettext_lazy as _
from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from apps.anatomy.api.serializers import BilingualTextSerializer
from apps.anatomy.models import AnatomicalRegion, AnatomicalSystem
from apps.assets.choices import AssetStatus, AssetType
from apps.assets.models import AnatomicalAsset
from apps.core.editorial import AcademicStatus
from apps.learning.api.serializers import StructureRefSerializer

from .. import services
from ..choices import (
    GENERATED_KINDS,
    MODEL_KINDS,
    AssessmentMode,
    AssessmentScope,
    AttemptStatus,
    QuestionKind,
)
from ..models import Assessment, Attempt, AttemptItem

PRACTICE_MAX_QUESTIONS = 50


class AttemptAssetSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    title = serializers.CharField()
    version = serializers.CharField()


class AssessmentSerializer(serializers.Serializer):
    slug = serializers.SlugField()
    title = serializers.SerializerMethodField()
    description = serializers.SerializerMethodField()
    mode = serializers.ChoiceField(choices=AssessmentMode.choices)
    kinds = serializers.ListField(child=serializers.ChoiceField(choices=QuestionKind.choices))
    system_codes = serializers.ListField(child=serializers.CharField())
    region_codes = serializers.ListField(child=serializers.CharField())
    asset = AttemptAssetSerializer(allow_null=True)
    question_count = serializers.IntegerField()
    time_limit_minutes = serializers.IntegerField(allow_null=True)
    station_seconds = serializers.IntegerField(allow_null=True)
    passing_percent = serializers.IntegerField(allow_null=True)
    is_fictitious = serializers.BooleanField()

    @extend_schema_field(BilingualTextSerializer)
    def get_title(self, assessment: Assessment) -> dict[str, str]:
        return {"es": assessment.title_es, "en": assessment.title_en or assessment.title_es}

    @extend_schema_field(BilingualTextSerializer)
    def get_description(self, assessment: Assessment) -> dict[str, str]:
        return {
            "es": assessment.description_es,
            "en": assessment.description_en or assessment.description_es,
        }


class AssessmentCourseRefSerializer(serializers.Serializer):
    """Curso al que pertenece una evaluación del curso (ADR 0046)."""

    id = serializers.UUIDField()
    title = serializers.CharField()


class AssessmentRefSerializer(serializers.Serializer):
    slug = serializers.SlugField()
    title = serializers.SerializerMethodField()
    course = serializers.SerializerMethodField()

    @extend_schema_field(BilingualTextSerializer)
    def get_title(self, assessment: Assessment) -> dict[str, str]:
        return {"es": assessment.title_es, "en": assessment.title_en or assessment.title_es}

    @extend_schema_field(AssessmentCourseRefSerializer(allow_null=True))
    def get_course(self, assessment: Assessment) -> dict[str, Any] | None:
        if assessment.scope != AssessmentScope.COURSE:
            return None
        item = getattr(assessment, "course_item", None)
        if item is None:
            return None
        course = item.module.course
        return {"id": course.pk, "title": course.title}


# --- Empezar un intento --------------------------------------------------------------------


class PracticeSettingsSerializer(serializers.Serializer):
    """Ajustes de una práctica libre."""

    kinds = serializers.ListField(
        child=serializers.ChoiceField(choices=QuestionKind.choices), min_length=1
    )
    system_codes = serializers.ListField(
        child=serializers.CharField(max_length=64), required=False, default=list
    )
    region_codes = serializers.ListField(
        child=serializers.CharField(max_length=64), required=False, default=list
    )
    asset = serializers.UUIDField(
        required=False,
        allow_null=True,
        default=None,
        help_text="Modelo 3D aprobado; obligatorio para identificación 3D y spotter.",
    )
    question_count = serializers.IntegerField(
        min_value=1, max_value=PRACTICE_MAX_QUESTIONS, default=10
    )
    mode = serializers.ChoiceField(choices=AssessmentMode.choices, default=AssessmentMode.PRACTICE)
    time_limit_minutes = serializers.IntegerField(
        min_value=1, max_value=180, required=False, allow_null=True, default=None
    )
    station_seconds = serializers.IntegerField(
        min_value=10, max_value=600, required=False, allow_null=True, default=None
    )
    fictitious = serializers.BooleanField(
        default=False,
        help_text="Solo en desarrollo: preguntas sobre los datos FICTICIOS (sin modelo 3D).",
    )

    def validate_kinds(self, kinds: list[str]) -> list[str]:
        if len(set(kinds)) != len(kinds):
            raise serializers.ValidationError(_("Each question type can only be chosen once."))
        if set(kinds) - GENERATED_KINDS:
            raise serializers.ValidationError(_("Clinical cases are solved from their own page."))
        return kinds

    def validate_system_codes(self, codes: list[str]) -> list[str]:
        known = set(AnatomicalSystem.objects.filter(code__in=codes).values_list("code", flat=True))
        if unknown := sorted(set(codes) - known):
            raise serializers.ValidationError(_("Unknown systems: %s.") % ", ".join(unknown))
        return codes

    def validate_region_codes(self, codes: list[str]) -> list[str]:
        known = set(AnatomicalRegion.objects.filter(code__in=codes).values_list("code", flat=True))
        if unknown := sorted(set(codes) - known):
            raise serializers.ValidationError(_("Unknown regions: %s.") % ", ".join(unknown))
        return codes

    def validate(self, attrs: dict[str, Any]) -> dict[str, Any]:
        asset_id = attrs.get("asset")
        if asset_id is not None:
            asset = AnatomicalAsset.objects.filter(
                pk=asset_id, asset_type=AssetType.MODEL_3D, status=AssetStatus.APPROVED
            ).first()
            if asset is None:
                raise serializers.ValidationError({"asset": [_("Choose an approved 3D model.")]})
            attrs["asset"] = asset
            attrs["fictitious"] = asset.is_fictitious
        elif set(attrs["kinds"]) & MODEL_KINDS:
            raise serializers.ValidationError(
                {"asset": [_("3D questions need an approved 3D model.")]}
            )
        if attrs["fictitious"] and not services.fictitious_allowed():
            raise serializers.ValidationError(
                {"fictitious": [_("Fictitious content is not available here.")]}
            )
        attrs["passing_percent"] = None
        return attrs


class StartAttemptSerializer(serializers.Serializer):
    assessment = serializers.SlugField(
        required=False, help_text="Evaluación publicada que se quiere hacer."
    )
    practice = PracticeSettingsSerializer(required=False, help_text="O una práctica libre.")
    case = serializers.SlugField(required=False, help_text="O un caso clínico publicado.")

    def validate(self, attrs: dict[str, Any]) -> dict[str, Any]:
        if sum(key in attrs for key in ("assessment", "practice", "case")) != 1:
            raise serializers.ValidationError(_("Choose an assessment or free practice."))
        return attrs


# --- Intentos ------------------------------------------------------------------------------


class CaseRefSerializer(serializers.Serializer):
    """Caso clínico del intento: su presentación se lee durante las preguntas."""

    slug = serializers.SlugField()
    title = BilingualTextSerializer()
    presentation = BilingualTextSerializer()


class OptionSerializer(serializers.Serializer):
    id = serializers.CharField()
    label = BilingualTextSerializer()


class AnswerSerializer(serializers.Serializer):
    """Respuesta: ``option`` (opción múltiple), ``structure_id`` (identificación 3D) o
    ``text`` (spotter)."""

    option = serializers.CharField(required=False, max_length=8)
    structure_id = serializers.UUIDField(required=False)
    text = serializers.CharField(
        required=False, allow_blank=True, max_length=255, trim_whitespace=False
    )


class SourceSerializer(serializers.Serializer):
    title = serializers.CharField()
    citation = serializers.CharField(allow_blank=True)
    locator = serializers.CharField(allow_blank=True)
    scope = serializers.CharField(allow_blank=True)
    url = serializers.CharField(allow_blank=True)


class AcceptedNamesSerializer(serializers.Serializer):
    es = serializers.ListField(child=serializers.CharField())
    en = serializers.ListField(child=serializers.CharField())


class FeedbackSerializer(serializers.Serializer):
    is_correct = serializers.BooleanField(
        allow_null=True, help_text="null: la pregunta quedó sin contestar."
    )
    correct_options = serializers.ListField(child=serializers.CharField())
    structures = StructureRefSerializer(
        many=True,
        help_text="Estructuras de la respuesta (la preguntada y la correcta), para sus fichas.",
    )
    accepted_names = AcceptedNamesSerializer(allow_null=True)
    explanation = BilingualTextSerializer()
    sources = SourceSerializer(many=True)


class AttemptItemSerializer(serializers.Serializer):
    position = serializers.IntegerField()
    kind = serializers.ChoiceField(choices=QuestionKind.choices)
    prompt = BilingualTextSerializer()
    options = OptionSerializer(many=True)
    highlight = serializers.ListField(
        child=serializers.UUIDField(),
        help_text="Spotter: estructuras que hay que resaltar en el visor.",
    )
    academic_status = serializers.ChoiceField(choices=AcademicStatus.choices)
    station_seconds = serializers.IntegerField(allow_null=True)
    opened_at = serializers.DateTimeField(allow_null=True)
    answer = AnswerSerializer(allow_null=True)
    answered_at = serializers.DateTimeField(allow_null=True)
    feedback = serializers.SerializerMethodField()

    @extend_schema_field(FeedbackSerializer(allow_null=True))
    def get_feedback(self, item: AttemptItem) -> dict[str, Any] | None:
        if not services.feedback_visible(item):
            return None
        stored = item.feedback
        return {
            "is_correct": item.is_correct,
            "correct_options": stored.get("correct_options", []),
            "structures": stored.get("structures", []),
            "accepted_names": stored.get("accepted_names"),
            "explanation": stored.get("explanation", {"es": "", "en": ""}),
            "sources": stored.get("sources", []),
        }


class AttemptSettingsSerializer(serializers.Serializer):
    kinds = serializers.ListField(child=serializers.ChoiceField(choices=QuestionKind.choices))
    system_codes = serializers.ListField(child=serializers.CharField())
    region_codes = serializers.ListField(child=serializers.CharField())
    question_count = serializers.IntegerField(help_text="Preguntas pedidas.")
    time_limit_minutes = serializers.IntegerField(allow_null=True)
    station_seconds = serializers.IntegerField(allow_null=True)
    passing_percent = serializers.IntegerField(allow_null=True)


class AttemptSummarySerializer(serializers.Serializer):
    id = serializers.UUIDField()
    mode = serializers.ChoiceField(choices=AssessmentMode.choices)
    status = serializers.ChoiceField(choices=AttemptStatus.choices)
    assessment = AssessmentRefSerializer(allow_null=True)
    case = serializers.SerializerMethodField()
    asset = AttemptAssetSerializer(allow_null=True)
    settings = AttemptSettingsSerializer()
    question_count = serializers.IntegerField(help_text="Preguntas generadas.")
    answered_count = serializers.IntegerField()
    correct_count = serializers.SerializerMethodField(
        help_text="null en un examen en curso: se conoce al terminar."
    )
    score_percent = serializers.FloatField(allow_null=True)
    passing_percent = serializers.IntegerField(allow_null=True)
    passed = serializers.BooleanField(allow_null=True)
    started_at = serializers.DateTimeField()
    deadline = serializers.DateTimeField(allow_null=True)
    finished_at = serializers.DateTimeField(allow_null=True)
    results_available_at = serializers.DateTimeField(
        allow_null=True,
        help_text=(
            "Evaluaciones de un curso con los resultados al cerrar: hasta esta hora no se ven "
            "la puntuación ni las respuestas correctas."
        ),
    )
    is_fictitious = serializers.BooleanField()

    @extend_schema_field(CaseRefSerializer(allow_null=True))
    def get_case(self, attempt: Attempt) -> dict[str, Any] | None:
        published = getattr(attempt.case, "published", None) if attempt.case_id else None
        if published is None:
            return None
        return {
            "slug": published.slug,
            "title": published.data["title"],
            "presentation": published.data.get("presentation") or {"es": "", "en": ""},
        }

    @extend_schema_field(serializers.IntegerField(allow_null=True))
    def get_correct_count(self, attempt: Attempt) -> int | None:
        if attempt.mode == AssessmentMode.EXAM and attempt.status == AttemptStatus.IN_PROGRESS:
            return None
        if attempt.results_hidden():
            return None
        return attempt.correct_count


class AttemptSerializer(AttemptSummarySerializer):
    items = serializers.SerializerMethodField()

    @extend_schema_field(AttemptItemSerializer(many=True))
    def get_items(self, attempt: Attempt) -> list[dict[str, Any]]:
        items = list(attempt.items.all())
        for item in items:
            item.attempt = attempt
        return AttemptItemSerializer(items, many=True).data


# --- Estadísticas --------------------------------------------------------------------------


class AttemptTotalsSerializer(serializers.Serializer):
    in_progress = serializers.IntegerField()
    finished = serializers.IntegerField()
    expired = serializers.IntegerField()


class KindCountSerializer(serializers.Serializer):
    key = serializers.ChoiceField(choices=QuestionKind.choices)
    answered = serializers.IntegerField()
    correct = serializers.IntegerField()


class NamedCountSerializer(serializers.Serializer):
    key = serializers.CharField()
    name = BilingualTextSerializer()
    answered = serializers.IntegerField()
    correct = serializers.IntegerField()


class FrequentErrorSerializer(serializers.Serializer):
    structure = StructureRefSerializer()
    errors = serializers.IntegerField()
    last_error_at = serializers.DateTimeField()


class MasteryTotalsSerializer(serializers.Serializer):
    seen = serializers.IntegerField()
    studied = serializers.IntegerField()
    mastered = serializers.IntegerField()


class StatisticsSerializer(serializers.Serializer):
    attempts = AttemptTotalsSerializer()
    answered = serializers.IntegerField()
    correct = serializers.IntegerField()
    accuracy_percent = serializers.FloatField(allow_null=True)
    by_kind = KindCountSerializer(many=True)
    advanced_locked = serializers.BooleanField(
        help_text="Plan Free: sin sistema, región ni errores frecuentes (son de Plus)."
    )
    by_system = NamedCountSerializer(many=True)
    by_region = NamedCountSerializer(many=True)
    frequent_errors = FrequentErrorSerializer(many=True)
    mastery = MasteryTotalsSerializer()
    recent = AttemptSummarySerializer(many=True)
