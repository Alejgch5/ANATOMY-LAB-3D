"""Laboratorio de evaluación (Fase 6; ADR 0040).

- ``Assessment`` (assessments): evaluación que configura el equipo editorial (tipos de pregunta,
  alcance, número de preguntas, tiempo, modo y umbral de aprobado). No contiene afirmaciones
  anatómicas: las preguntas se generan, desde el contenido publicado, al empezar cada intento.
- ``Attempt`` (assessment_attempts): intento de un usuario, de una evaluación o de una práctica
  libre, con sus ajustes y la semilla del sorteo.
- ``AttemptItem`` (assessment_items): cada pregunta del intento, congelada al empezar (enunciado,
  opciones, clave de corrección, explicación y fuentes), con la respuesta del usuario.

Correspondencia con las tablas educativas del documento maestro: quizzes y spotter_exams →
assessments (modo y tipos de pregunta); questions y spotter_items → assessment_items (se generan
en cada intento); answers → las opciones de cada pregunta; attempts → assessment_attempts;
responses → la respuesta guardada en cada pregunta; grades → la puntuación del intento.

Los intentos y sus respuestas son datos personales: solo los consulta su titular.
"""

import uuid

from django.conf import settings
from django.contrib.postgres.fields import ArrayField
from django.core.exceptions import ValidationError
from django.core.serializers.json import DjangoJSONEncoder
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models
from django.utils import timezone
from django.utils.translation import gettext_lazy as _

from apps.anatomy.models import (
    AnatomicalRegion,
    AnatomicalStructure,
    AnatomicalSystem,
    StructureRelationship,
)
from apps.assets.choices import AssetStatus, AssetType
from apps.assets.models import AnatomicalAsset
from apps.core.models import TimeStampedModel

from .choices import (
    GENERATED_KINDS,
    MODEL_KINDS,
    AssessmentMode,
    AssessmentScope,
    AttemptStatus,
    QuestionKind,
)

MAX_QUESTIONS = 100
# Segmentos de /api/v1/assessments/ que no pueden ser el identificador de una evaluación.
RESERVED_SLUGS = frozenset({"attempts", "statistics"})


class Assessment(TimeStampedModel):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    slug = models.SlugField(_("identifier"), max_length=80, unique=True)
    title_es = models.CharField(_("title (Spanish)"), max_length=200)
    title_en = models.CharField(_("title (English)"), max_length=200, blank=True)
    description_es = models.TextField(_("description (Spanish)"), blank=True)
    description_en = models.TextField(_("description (English)"), blank=True)
    mode = models.CharField(
        _("mode"), max_length=8, choices=AssessmentMode.choices, default=AssessmentMode.PRACTICE
    )
    kinds = ArrayField(
        models.CharField(max_length=16, choices=QuestionKind.choices),
        verbose_name=_("question types"),
    )
    system_codes = ArrayField(
        models.CharField(max_length=64),
        default=list,
        blank=True,
        verbose_name=_("systems"),
        help_text=_("Codes of the systems the questions cover; empty means all of them."),
    )
    region_codes = ArrayField(
        models.CharField(max_length=64),
        default=list,
        blank=True,
        verbose_name=_("regions"),
        help_text=_(
            "Codes of the regions the questions cover (with their subregions); empty means all."
        ),
    )
    asset = models.ForeignKey(
        AnatomicalAsset,
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="assessments",
        verbose_name=_("3D model"),
        help_text=_("Required for 3D identification and spotter questions."),
    )
    question_count = models.PositiveSmallIntegerField(
        _("number of questions"),
        default=10,
        validators=[MinValueValidator(1), MaxValueValidator(MAX_QUESTIONS)],
    )
    time_limit_minutes = models.PositiveSmallIntegerField(
        _("time limit (minutes)"),
        null=True,
        blank=True,
        validators=[MinValueValidator(1), MaxValueValidator(300)],
    )
    station_seconds = models.PositiveSmallIntegerField(
        _("seconds per spotter station"),
        null=True,
        blank=True,
        validators=[MinValueValidator(10), MaxValueValidator(600)],
    )
    passing_percent = models.PositiveSmallIntegerField(
        _("percentage to pass"),
        null=True,
        blank=True,
        validators=[MinValueValidator(1), MaxValueValidator(100)],
        help_text=_("Empty: the result is shown without a pass mark."),
    )
    scope = models.CharField(
        _("scope"),
        max_length=8,
        choices=AssessmentScope.choices,
        default=AssessmentScope.PUBLIC,
        help_text=_(
            "Public assessments appear in the assessment lab when published; course assessments "
            "are configured by a teacher and only the students of the course can take them."
        ),
    )
    is_published = models.BooleanField(_("published"), default=False)
    published_at = models.DateTimeField(_("published at"), null=True, blank=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
        verbose_name=_("created by"),
    )
    is_fictitious = models.BooleanField(_("fictitious data"), default=False)

    class Meta:
        db_table = "assessments"
        ordering = ["title_es"]
        verbose_name = _("assessment")
        verbose_name_plural = _("assessments")

    def __str__(self) -> str:
        return self.title_es

    def clean(self) -> None:
        super().clean()
        errors: dict[str, list[str]] = {}
        if self.slug in RESERVED_SLUGS:
            errors["slug"] = [_("This identifier is reserved.")]
        if not self.kinds:
            errors["kinds"] = [_("Choose at least one question type.")]
        elif len(set(self.kinds)) != len(self.kinds):
            errors["kinds"] = [_("Each question type can only be chosen once.")]
        elif set(self.kinds) - GENERATED_KINDS:
            errors["kinds"] = [_("Clinical cases are solved from their own page.")]
        unknown_systems = set(self.system_codes) - set(
            AnatomicalSystem.objects.filter(code__in=self.system_codes).values_list(
                "code", flat=True
            )
        )
        if unknown_systems:
            errors["system_codes"] = [
                _("Unknown systems: %s.") % ", ".join(sorted(unknown_systems))
            ]
        unknown_regions = set(self.region_codes) - set(
            AnatomicalRegion.objects.filter(code__in=self.region_codes).values_list(
                "code", flat=True
            )
        )
        if unknown_regions:
            errors["region_codes"] = [
                _("Unknown regions: %s.") % ", ".join(sorted(unknown_regions))
            ]
        if set(self.kinds or []) & MODEL_KINDS and self.asset_id is None:
            errors["asset"] = [_("3D questions need an approved 3D model.")]
        if self.asset_id is not None:
            if (
                self.asset.asset_type != AssetType.MODEL_3D
                or self.asset.status != AssetStatus.APPROVED
            ):
                errors["asset"] = [_("Choose an approved 3D model.")]
            elif self.asset.is_fictitious != self.is_fictitious:
                errors["asset"] = [_("Real and fictitious content cannot be mixed.")]
        if errors:
            raise ValidationError(errors)


class Attempt(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="assessment_attempts",
        verbose_name=_("user"),
    )
    assessment = models.ForeignKey(
        Assessment,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="attempts",
        verbose_name=_("assessment"),
        help_text=_("Empty for free practice."),
    )
    case = models.ForeignKey(
        "learning.LearningItem",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
        verbose_name=_("clinical case"),
        help_text=_("Clinical case being solved, if any."),
    )
    mode = models.CharField(_("mode"), max_length=8, choices=AssessmentMode.choices)
    settings = models.JSONField(_("settings"), encoder=DjangoJSONEncoder)
    asset = models.ForeignKey(
        AnatomicalAsset,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
        verbose_name=_("3D model"),
    )
    seed = models.PositiveIntegerField(_("draw seed"))
    status = models.CharField(
        _("status"),
        max_length=12,
        choices=AttemptStatus.choices,
        default=AttemptStatus.IN_PROGRESS,
    )
    question_count = models.PositiveSmallIntegerField(_("number of questions"))
    answered_count = models.PositiveSmallIntegerField(_("questions answered"), default=0)
    correct_count = models.PositiveSmallIntegerField(_("correct answers"), default=0)
    passing_percent = models.PositiveSmallIntegerField(
        _("percentage to pass"), null=True, blank=True
    )
    started_at = models.DateTimeField(_("started at"))
    deadline = models.DateTimeField(_("deadline"), null=True, blank=True)
    finished_at = models.DateTimeField(_("finished at"), null=True, blank=True)
    # Evaluaciones de un curso con los resultados al cerrar la ventana (ADR 0046): hasta esta
    # hora, el estudiante no ve la puntuación ni las respuestas correctas.
    results_available_at = models.DateTimeField(_("results available at"), null=True, blank=True)
    # El dominio por estructura de un examen con los resultados ocultos se registra cuando
    # se pueden ver (tarea assessments.release_results): antes los delataría.
    mastery_pending = models.BooleanField(_("mastery pending"), default=False)
    is_fictitious = models.BooleanField(_("fictitious data"), default=False)

    class Meta:
        db_table = "assessment_attempts"
        ordering = ["-started_at"]
        verbose_name = _("assessment attempt")
        verbose_name_plural = _("assessment attempts")
        indexes = [
            models.Index(fields=["user", "-started_at"], name="assessment_attempts_user_idx")
        ]

    def __str__(self) -> str:
        return f"{self.user} · {self.started_at:%Y-%m-%d %H:%M} · {self.status}"

    def results_hidden(self, now=None) -> bool:
        """True mientras los resultados de este intento todavía no se pueden ver."""
        if self.results_available_at is None:
            return False
        return (now or timezone.now()) < self.results_available_at

    @property
    def raw_score_percent(self) -> float | None:
        """Puntuación aunque los resultados estén ocultos (la ven los docentes del curso)."""
        if self.status == AttemptStatus.IN_PROGRESS or not self.question_count:
            return None
        return round(100 * self.correct_count / self.question_count, 1)

    @property
    def score_percent(self) -> float | None:
        if self.results_hidden():
            return None
        return self.raw_score_percent

    @property
    def passed(self) -> bool | None:
        score = self.score_percent
        if score is None or self.passing_percent is None:
            return None
        return score >= self.passing_percent

    @property
    def raw_passed(self) -> bool | None:
        score = self.raw_score_percent
        if score is None or self.passing_percent is None:
            return None
        return score >= self.passing_percent


class AttemptItem(models.Model):
    """Pregunta de un intento con la respuesta del usuario.

    ``answer_key`` no sale nunca del servidor; ``feedback`` (respuesta correcta, explicación y
    fuentes) se muestra después de contestar en práctica y al terminar en examen.
    """

    attempt = models.ForeignKey(
        Attempt, on_delete=models.CASCADE, related_name="items", verbose_name=_("attempt")
    )
    position = models.PositiveSmallIntegerField(_("position"))
    kind = models.CharField(_("question type"), max_length=16, choices=QuestionKind.choices)
    subject = models.ForeignKey(
        AnatomicalStructure,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
        verbose_name=_("structure asked about"),
    )
    relationship = models.ForeignKey(
        StructureRelationship,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
        verbose_name=_("relationship"),
    )
    prompt = models.JSONField(_("question"), encoder=DjangoJSONEncoder)
    options = models.JSONField(_("options"), default=list, blank=True, encoder=DjangoJSONEncoder)
    highlight = models.JSONField(
        _("highlighted structures"), default=list, blank=True, encoder=DjangoJSONEncoder
    )
    answer_key = models.JSONField(_("answer key"), encoder=DjangoJSONEncoder)
    feedback = models.JSONField(_("feedback"), encoder=DjangoJSONEncoder)
    system_codes = ArrayField(models.CharField(max_length=64), default=list, blank=True)
    region_codes = ArrayField(models.CharField(max_length=64), default=list, blank=True)
    academic_status = models.CharField(_("academic review"), max_length=20)
    station_seconds = models.PositiveSmallIntegerField(
        _("seconds per station"), null=True, blank=True
    )
    opened_at = models.DateTimeField(_("opened at"), null=True, blank=True)
    answer = models.JSONField(_("answer"), null=True, blank=True, encoder=DjangoJSONEncoder)
    is_correct = models.BooleanField(_("correct"), null=True, blank=True)
    answered_at = models.DateTimeField(_("answered at"), null=True, blank=True)

    class Meta:
        db_table = "assessment_items"
        ordering = ["attempt", "position"]
        verbose_name = _("question of an attempt")
        verbose_name_plural = _("questions of attempts")
        constraints = [
            models.UniqueConstraint(
                fields=["attempt", "position"], name="assessment_items_unique_position"
            ),
        ]

    def __str__(self) -> str:
        return f"{self.attempt_id} · {self.position} · {self.kind}"
