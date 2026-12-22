"""Serializadores de /api/v1/institutions/ y /api/v1/courses/ (contrato 1.8.0)."""

from typing import Any

from django.utils.translation import gettext_lazy as _
from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from apps.anatomy.api.serializers import BilingualTextSerializer
from apps.anatomy.models import AnatomicalRegion, AnatomicalSystem
from apps.assessments.api.serializers import AttemptAssetSerializer, NamedCountSerializer
from apps.assessments.choices import GENERATED_KINDS, AssessmentMode, QuestionKind
from apps.assessments.models import MAX_QUESTIONS
from apps.assets.choices import AssetStatus, AssetType
from apps.assets.models import AnatomicalAsset
from apps.learning.choices import LearningKind

from ..choices import (
    CourseItemKind,
    CourseRole,
    CourseStatus,
    InstitutionRole,
    InvitationStatus,
    ResultsVisibility,
)
from ..models import MAX_ATTEMPTS_LIMIT, CourseItem


class UserRefSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    first_name = serializers.CharField()
    last_name = serializers.CharField()
    email = serializers.EmailField()


class PersonSerializer(serializers.Serializer):
    """Nombre de un docente (lo ven también sus estudiantes; sin el correo)."""

    id = serializers.UUIDField()
    first_name = serializers.CharField()
    last_name = serializers.CharField()


# --- Instituciones ---------------------------------------------------------------------------


class InstitutionRefSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    name = serializers.CharField()
    is_fictitious = serializers.BooleanField()


class InstitutionLicenseSerializer(serializers.Serializer):
    """Licencia vigente (ADR 0050): la ven la administración y el profesorado."""

    starts_on = serializers.DateField()
    ends_on = serializers.DateField(allow_null=True)
    max_students = serializers.IntegerField(allow_null=True)
    max_teachers = serializers.IntegerField(allow_null=True)
    students = serializers.IntegerField(help_text="Plazas de estudiante ocupadas.")
    teachers = serializers.IntegerField(help_text="Plazas de docente ocupadas.")
    includes_plus = serializers.BooleanField()


class InstitutionSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    name = serializers.CharField()
    country = serializers.CharField()
    website = serializers.CharField()
    email_domains = serializers.ListField(child=serializers.CharField())
    is_active = serializers.BooleanField()
    is_fictitious = serializers.BooleanField()
    my_roles = serializers.ListField(
        child=serializers.ChoiceField(choices=InstitutionRole.choices),
        help_text="Roles del usuario en la institución.",
    )
    licensed = serializers.BooleanField(
        help_text="Tiene una licencia Institution vigente; si no, está en solo lectura."
    )
    license = InstitutionLicenseSerializer(
        allow_null=True, help_text="Solo para la administración y el profesorado."
    )


class MemberSerializer(serializers.Serializer):
    user = UserRefSerializer()
    roles = serializers.ListField(child=serializers.ChoiceField(choices=InstitutionRole.choices))
    joined_at = serializers.DateTimeField()


class PaginatedMemberListSerializer(serializers.Serializer):
    """Página de miembros (misma forma que el resto de listas paginadas de la API)."""

    count = serializers.IntegerField()
    next = serializers.URLField(allow_null=True, required=False)
    previous = serializers.URLField(allow_null=True, required=False)
    results = MemberSerializer(many=True)


class MemberRolesSerializer(serializers.Serializer):
    roles = serializers.ListField(
        child=serializers.ChoiceField(choices=InstitutionRole.choices), min_length=1
    )


class InvitationCreateSerializer(serializers.Serializer):
    email = serializers.EmailField()
    role = serializers.ChoiceField(choices=InstitutionRole.choices)


class InvitationSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    institution = InstitutionRefSerializer()
    email = serializers.EmailField()
    role = serializers.ChoiceField(choices=InstitutionRole.choices)
    status = serializers.ChoiceField(choices=InvitationStatus.choices)
    invited_by = PersonSerializer(allow_null=True)
    created_at = serializers.DateTimeField()
    expires_at = serializers.DateTimeField()


class CourseStatisticsRowSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    title = serializers.CharField()
    status = serializers.ChoiceField(choices=CourseStatus.choices)
    students = serializers.IntegerField()
    teachers = serializers.IntegerField()
    completion = serializers.FloatField(
        allow_null=True, help_text="Porcentaje de elementos hechos."
    )
    average_score = serializers.FloatField(allow_null=True)


class RoleCountsSerializer(serializers.Serializer):
    STUDENT = serializers.IntegerField()
    TEACHER = serializers.IntegerField()
    INSTITUTION_ADMIN = serializers.IntegerField()


class StatusCountsSerializer(serializers.Serializer):
    DRAFT = serializers.IntegerField()
    ACTIVE = serializers.IntegerField()
    ARCHIVED = serializers.IntegerField()


class InstitutionStatisticsSerializer(serializers.Serializer):
    members = RoleCountsSerializer()
    courses = StatusCountsSerializer()
    students_enrolled = serializers.IntegerField(help_text="En cursos activos.")
    students_active = serializers.IntegerField(
        help_text="Con actividad reciente en el contenido de los cursos."
    )
    active_days = serializers.IntegerField()
    per_course = CourseStatisticsRowSerializer(many=True)


# --- Cursos ----------------------------------------------------------------------------------


class CourseWriteSerializer(serializers.Serializer):
    title = serializers.CharField(max_length=200)
    code = serializers.CharField(max_length=40, required=False, allow_blank=True)
    term = serializers.CharField(max_length=80, required=False, allow_blank=True)
    description = serializers.CharField(required=False, allow_blank=True)
    status = serializers.ChoiceField(choices=CourseStatus.choices, required=False)
    join_enabled = serializers.BooleanField(required=False)


class CourseCountsSerializer(serializers.Serializer):
    students = serializers.IntegerField()
    teachers = serializers.IntegerField()
    items = serializers.IntegerField()


class CourseSummarySerializer(serializers.Serializer):
    id = serializers.UUIDField()
    title = serializers.CharField()
    code = serializers.CharField()
    term = serializers.CharField()
    status = serializers.ChoiceField(choices=CourseStatus.choices)
    institution = InstitutionRefSerializer()
    my_role = serializers.ChoiceField(
        choices=CourseRole.choices,
        allow_null=True,
        help_text="null para la administración institucional que no da el curso.",
    )
    counts = CourseCountsSerializer()


class JoinSerializer(serializers.Serializer):
    code = serializers.CharField(max_length=20)


class GroupSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    name = serializers.CharField()
    student_count = serializers.IntegerField()


class GroupWriteSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=100)


class ModuleWriteSerializer(serializers.Serializer):
    title = serializers.CharField(max_length=200)
    description = serializers.CharField(required=False, allow_blank=True)
    position = serializers.IntegerField(min_value=0, required=False)


class ActivityRefSerializer(serializers.Serializer):
    kind = serializers.ChoiceField(choices=LearningKind.choices)
    slug = serializers.SlugField()
    title = BilingualTextSerializer()
    level = serializers.CharField()
    estimated_minutes = serializers.IntegerField()
    step_count = serializers.IntegerField()
    is_fictitious = serializers.BooleanField()


class CourseAssessmentSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    title = BilingualTextSerializer()
    description = BilingualTextSerializer()
    mode = serializers.ChoiceField(choices=AssessmentMode.choices)
    kinds = serializers.ListField(child=serializers.ChoiceField(choices=QuestionKind.choices))
    system_codes = serializers.ListField(child=serializers.CharField())
    region_codes = serializers.ListField(child=serializers.CharField())
    asset = AttemptAssetSerializer(allow_null=True)
    question_count = serializers.IntegerField()
    time_limit_minutes = serializers.IntegerField(allow_null=True)
    station_seconds = serializers.IntegerField(allow_null=True)
    passing_percent = serializers.IntegerField(allow_null=True)


class CourseItemSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    module = serializers.UUIDField(source="module_id")
    position = serializers.IntegerField()
    kind = serializers.ChoiceField(choices=CourseItemKind.choices)
    notes = serializers.CharField(help_text="Indicaciones del docente.")
    available_from = serializers.DateTimeField(allow_null=True)
    due_at = serializers.DateTimeField(allow_null=True)
    max_attempts = serializers.IntegerField(allow_null=True)
    results_visibility = serializers.ChoiceField(choices=ResultsVisibility.choices)
    group_ids = serializers.SerializerMethodField()
    is_open = serializers.SerializerMethodField()
    activity = serializers.SerializerMethodField()
    assessment = serializers.SerializerMethodField()

    @extend_schema_field(serializers.ListField(child=serializers.UUIDField()))
    def get_group_ids(self, item: CourseItem) -> list[str]:
        return sorted(str(group.pk) for group in item.groups.all())

    @extend_schema_field(serializers.BooleanField())
    def get_is_open(self, item: CourseItem) -> bool:
        return item.is_open()

    @extend_schema_field(ActivityRefSerializer(allow_null=True))
    def get_activity(self, item: CourseItem) -> dict[str, Any] | None:
        published = getattr(item.activity, "published", None) if item.activity_id else None
        if published is None:
            return None  # actividad retirada: el elemento queda sin contenido
        return {
            "kind": published.kind,
            "slug": published.slug,
            "title": {"es": published.title_es, "en": published.title_en or published.title_es},
            "level": published.level,
            "estimated_minutes": published.estimated_minutes,
            "step_count": published.step_count,
            "is_fictitious": published.is_fictitious,
        }

    @extend_schema_field(CourseAssessmentSerializer(allow_null=True))
    def get_assessment(self, item: CourseItem) -> dict[str, Any] | None:
        assessment = item.assessment
        if assessment is None:
            return None
        return {
            "id": assessment.pk,
            "title": {"es": assessment.title_es, "en": assessment.title_en or assessment.title_es},
            "description": {
                "es": assessment.description_es,
                "en": assessment.description_en or assessment.description_es,
            },
            "mode": assessment.mode,
            "kinds": list(assessment.kinds),
            "system_codes": list(assessment.system_codes),
            "region_codes": list(assessment.region_codes),
            "asset": (
                {
                    "id": assessment.asset.pk,
                    "title": assessment.asset.title,
                    "version": assessment.asset.version,
                }
                if assessment.asset_id
                else None
            ),
            "question_count": assessment.question_count,
            "time_limit_minutes": assessment.time_limit_minutes,
            "station_seconds": assessment.station_seconds,
            "passing_percent": assessment.passing_percent,
        }


class ModuleSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    title = serializers.CharField()
    description = serializers.CharField()
    position = serializers.IntegerField()
    items = CourseItemSerializer(many=True)


class CourseDetailSerializer(CourseSummarySerializer):
    description = serializers.CharField()
    join_enabled = serializers.BooleanField()
    join_code = serializers.CharField(
        allow_null=True, help_text="Solo para los docentes y la administración."
    )
    teachers = PersonSerializer(many=True)
    groups = GroupSerializer(many=True, help_text="Al estudiante, solo el suyo.")
    my_group = serializers.UUIDField(allow_null=True)
    can_teach = serializers.BooleanField()
    can_administer = serializers.BooleanField()
    licensed = serializers.BooleanField(
        help_text="La institución tiene licencia vigente; si no, el curso es de solo lectura."
    )
    modules = ModuleSerializer(many=True)


class CourseAssessmentConfigSerializer(serializers.Serializer):
    """Configuración de una evaluación del curso (el mismo motor del laboratorio)."""

    title = serializers.CharField(max_length=200)
    description = serializers.CharField(required=False, allow_blank=True)
    kinds = serializers.ListField(
        child=serializers.ChoiceField(choices=QuestionKind.choices), min_length=1
    )
    system_codes = serializers.ListField(child=serializers.CharField(max_length=64), required=False)
    region_codes = serializers.ListField(child=serializers.CharField(max_length=64), required=False)
    asset = serializers.UUIDField(required=False, allow_null=True)
    question_count = serializers.IntegerField(min_value=1, max_value=MAX_QUESTIONS, required=False)
    mode = serializers.ChoiceField(choices=AssessmentMode.choices, required=False)
    time_limit_minutes = serializers.IntegerField(
        min_value=1, max_value=300, required=False, allow_null=True
    )
    station_seconds = serializers.IntegerField(
        min_value=10, max_value=600, required=False, allow_null=True
    )
    passing_percent = serializers.IntegerField(
        min_value=1, max_value=100, required=False, allow_null=True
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

    def validate_asset(self, asset_id: Any) -> AnatomicalAsset | None:
        if asset_id is None:
            return None
        asset = AnatomicalAsset.objects.filter(
            pk=asset_id, asset_type=AssetType.MODEL_3D, status=AssetStatus.APPROVED
        ).first()
        if asset is None:
            raise serializers.ValidationError(_("Choose an approved 3D model."))
        return asset


class CourseAssessmentConfigUpdateSerializer(CourseAssessmentConfigSerializer):
    """Los mismos campos, todos opcionales (cambios parciales de la configuración)."""

    title = serializers.CharField(max_length=200, required=False)
    kinds = serializers.ListField(
        child=serializers.ChoiceField(choices=QuestionKind.choices), min_length=1, required=False
    )


class CourseItemCreateSerializer(serializers.Serializer):
    module = serializers.UUIDField()
    kind = serializers.ChoiceField(choices=CourseItemKind.choices)
    activity_kind = serializers.ChoiceField(
        choices=LearningKind.choices, required=False, help_text="Actividades: su tipo."
    )
    activity_slug = serializers.SlugField(
        required=False, help_text="Actividades: su identificador."
    )
    assessment = CourseAssessmentConfigSerializer(
        required=False, help_text="Evaluaciones: su configuración."
    )
    notes = serializers.CharField(required=False, allow_blank=True)
    available_from = serializers.DateTimeField(required=False, allow_null=True)
    due_at = serializers.DateTimeField(required=False, allow_null=True)
    max_attempts = serializers.IntegerField(
        min_value=1, max_value=MAX_ATTEMPTS_LIMIT, required=False, allow_null=True
    )
    results_visibility = serializers.ChoiceField(choices=ResultsVisibility.choices, required=False)
    groups = serializers.ListField(child=serializers.UUIDField(), required=False)

    def validate(self, attrs: dict[str, Any]) -> dict[str, Any]:
        if attrs["kind"] == CourseItemKind.ACTIVITY:
            if not attrs.get("activity_kind") or not attrs.get("activity_slug"):
                raise serializers.ValidationError(
                    {"activity_slug": [_("Choose a published activity.")]}
                )
        elif "assessment" not in attrs:
            raise serializers.ValidationError({"assessment": [_("Configure the assessment.")]})
        return attrs


class CourseItemUpdateSerializer(serializers.Serializer):
    module = serializers.UUIDField(required=False)
    position = serializers.IntegerField(min_value=0, required=False)
    notes = serializers.CharField(required=False, allow_blank=True)
    available_from = serializers.DateTimeField(required=False, allow_null=True)
    due_at = serializers.DateTimeField(required=False, allow_null=True)
    max_attempts = serializers.IntegerField(
        min_value=1, max_value=MAX_ATTEMPTS_LIMIT, required=False, allow_null=True
    )
    results_visibility = serializers.ChoiceField(choices=ResultsVisibility.choices, required=False)
    groups = serializers.ListField(child=serializers.UUIDField(), required=False)
    assessment = CourseAssessmentConfigUpdateSerializer(required=False)


class TeacherAddSerializer(serializers.Serializer):
    user = serializers.UUIDField(help_text="Docente de la institución.")


class StudentSerializer(serializers.Serializer):
    user = UserRefSerializer()
    group = GroupSerializer(allow_null=True)
    joined_at = serializers.DateTimeField()


class StudentUpdateSerializer(serializers.Serializer):
    group = serializers.UUIDField(allow_null=True)


# --- Calificaciones y estadísticas -----------------------------------------------------------


class GradeCellSerializer(serializers.Serializer):
    """Estado de un estudiante en un elemento: actividad o evaluación."""

    status = serializers.CharField(
        required=False, help_text="Actividades: NOT_STARTED, IN_PROGRESS o COMPLETED."
    )
    position = serializers.IntegerField(required=False, allow_null=True)
    step_count = serializers.IntegerField(required=False, allow_null=True)
    completed_at = serializers.DateTimeField(required=False, allow_null=True)
    late = serializers.BooleanField(required=False)
    attempts = serializers.IntegerField(required=False, help_text="Evaluaciones.")
    max_attempts = serializers.IntegerField(required=False, allow_null=True)
    best_score = serializers.FloatField(required=False, allow_null=True)
    passed = serializers.BooleanField(required=False, allow_null=True)
    last_attempt_at = serializers.DateTimeField(required=False, allow_null=True)
    in_progress_attempt = serializers.UUIDField(required=False, allow_null=True)
    results_hidden = serializers.BooleanField(required=False)
    results_available_at = serializers.DateTimeField(required=False, allow_null=True)


class GradebookItemSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    kind = serializers.ChoiceField(choices=CourseItemKind.choices)
    module = serializers.UUIDField()
    title = BilingualTextSerializer(allow_null=True)
    due_at = serializers.DateTimeField(allow_null=True)
    group_ids = serializers.ListField(child=serializers.UUIDField())


class GroupRefSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    name = serializers.CharField()


class GradebookRowSerializer(serializers.Serializer):
    user = UserRefSerializer()
    group = GroupRefSerializer(allow_null=True)
    cells = serializers.ListField(
        child=GradeCellSerializer(allow_null=True),
        help_text="Una por elemento; null si no va dirigido a su grupo.",
    )
    done = serializers.IntegerField()
    total = serializers.IntegerField()


class GradebookSerializer(serializers.Serializer):
    items = GradebookItemSerializer(many=True)
    students = GradebookRowSerializer(many=True)


class MyProgressEntrySerializer(GradeCellSerializer):
    item = serializers.UUIDField()


class ItemStatisticsSerializer(GradebookItemSerializer):
    students = serializers.IntegerField()
    started = serializers.IntegerField()
    completed = serializers.IntegerField()
    average_score = serializers.FloatField(required=False, allow_null=True)
    pass_rate = serializers.FloatField(required=False, allow_null=True)


class CourseKindCountSerializer(serializers.Serializer):
    kind = serializers.ChoiceField(choices=QuestionKind.choices)
    answered = serializers.IntegerField()
    correct = serializers.IntegerField()


class CourseStructureNameSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    code = serializers.CharField()
    name = BilingualTextSerializer()


class CourseFrequentErrorSerializer(serializers.Serializer):
    structure = CourseStructureNameSerializer()
    errors = serializers.IntegerField()


class CourseStatisticsSerializer(serializers.Serializer):
    students = serializers.IntegerField()
    items = ItemStatisticsSerializer(many=True)
    by_kind = CourseKindCountSerializer(many=True)
    by_system = NamedCountSerializer(many=True)
    by_region = NamedCountSerializer(many=True)
    frequent_errors = CourseFrequentErrorSerializer(many=True)
