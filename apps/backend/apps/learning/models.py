"""Actividades didácticas: lecciones, recorridos y disecciones guiadas (ADR 0029) y casos
clínicos (Fase 6, ADR 0040).

``LearningItem`` reúne lo común (texto, nivel, región, modelo 3D, estructuras clave, citas y
flujo editorial) y cada tipo añade sus pasos en tablas propias (herencia multitabla de
Django). Como el contenido anatómico, solo se editan las copias de trabajo en borrador y los
estudiantes leen la instantánea publicada (``PublishedLearningItem``): nada sin revisar llega
a ellos (ADR 0012, ADR 0025).
"""

import uuid
from typing import ClassVar

from django.contrib.postgres.fields import ArrayField
from django.contrib.postgres.indexes import GinIndex
from django.core.exceptions import ValidationError
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models
from django.utils.translation import gettext_lazy as _

from apps.anatomy.models import AnatomicalRegion, AnatomicalStructure
from apps.assets.choices import AssetType
from apps.assets.models import AnatomicalAsset
from apps.core.editorial import EditorialModel, PublishedReviewState
from apps.core.models import TimeStampedModel

from .choices import LearningAccess, LearningKind, LearningLevel
from .scenes import scene_shape_errors


def _validate_scene(value: object) -> None:
    errors = scene_shape_errors(value)
    if errors:
        raise ValidationError(errors)


def scene_field() -> models.JSONField:
    return models.JSONField(
        _("3D scene"),
        null=True,
        blank=True,
        validators=[_validate_scene],
        help_text=_(
            "What the viewer shows in this step (optional). Keys: view, focus, select, hide, "
            "isolate {ids, mode}, dissection_level and labels. Structures by identifier."
        ),
    )


class LearningItem(EditorialModel):
    """Base de las actividades. ``kind`` lo fija cada subclase al guardar."""

    KIND: ClassVar[str] = ""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    kind = models.CharField(_("kind"), max_length=12, choices=LearningKind.choices, editable=False)
    slug = models.SlugField(
        _("slug"), max_length=80, unique=True, help_text=_("Address of the activity in the web.")
    )
    title_es = models.CharField(_("title (Spanish)"), max_length=200)
    title_en = models.CharField(_("title (English)"), max_length=200, blank=True)
    summary_es = models.TextField(_("summary (Spanish)"), blank=True)
    summary_en = models.TextField(_("summary (English)"), blank=True)
    level = models.CharField(
        _("level"),
        max_length=12,
        choices=LearningLevel.choices,
        default=LearningLevel.INTRODUCTORY,
    )
    estimated_minutes = models.PositiveSmallIntegerField(
        _("estimated minutes"),
        default=10,
        validators=[MinValueValidator(1), MaxValueValidator(600)],
    )
    access = models.CharField(
        _("access"),
        max_length=8,
        choices=LearningAccess.choices,
        default=LearningAccess.FREE,
        help_text=_(
            "Plus: complementary content or extended clinical case (ADR 0048). Its anatomical "
            "cards and models stay free."
        ),
    )
    region = models.ForeignKey(
        AnatomicalRegion,
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="learning_items",
        verbose_name=_("region"),
    )
    asset = models.ForeignKey(
        AnatomicalAsset,
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="learning_items",
        limit_choices_to={"asset_type": AssetType.MODEL_3D},
        verbose_name=_("3D model"),
        help_text=_("Model on which the 3D scenes of the activity are shown."),
    )
    structures = models.ManyToManyField(
        AnatomicalStructure,
        through="LearningItemStructure",
        related_name="learning_items",
        blank=True,
        verbose_name=_("key structures"),
    )

    class Meta:
        db_table = "learning_items"
        ordering = ["title_es"]
        verbose_name = _("learning activity")
        verbose_name_plural = _("learning activities")
        indexes = [
            models.Index(fields=["kind", "editorial_status"], name="learning_items_kind_idx"),
        ]

    def __str__(self) -> str:
        return self.title_es

    def save(self, *args, **kwargs) -> None:
        if not self.kind:
            self.kind = self.KIND
        super().save(*args, **kwargs)


class Lesson(LearningItem):
    KIND = LearningKind.LESSON

    objectives_es = models.TextField(
        _("objectives (Spanish)"), blank=True, help_text=_("One learning objective per line.")
    )
    objectives_en = models.TextField(_("objectives (English)"), blank=True)

    class Meta:
        db_table = "lessons"
        verbose_name = _("lesson")
        verbose_name_plural = _("lessons")


class LessonSection(TimeStampedModel):
    lesson = models.ForeignKey(
        Lesson, on_delete=models.CASCADE, related_name="sections", verbose_name=_("lesson")
    )
    order = models.PositiveSmallIntegerField(_("order"), default=0)
    heading_es = models.CharField(_("heading (Spanish)"), max_length=200)
    heading_en = models.CharField(_("heading (English)"), max_length=200, blank=True)
    body_es = models.TextField(
        _("text (Spanish)"), help_text=_("Plain text; a blank line separates paragraphs.")
    )
    body_en = models.TextField(_("text (English)"), blank=True)
    scene = scene_field()
    image = models.ForeignKey(
        AnatomicalAsset,
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="+",
        limit_choices_to={"asset_type": AssetType.IMAGE},
        verbose_name=_("image"),
    )

    class Meta:
        db_table = "lesson_sections"
        ordering = ["order", "id"]
        verbose_name = _("lesson section")
        verbose_name_plural = _("lesson sections")

    def __str__(self) -> str:
        return self.heading_es


class GuidedTour(LearningItem):
    """Recorrido por un modelo 3D: cada parada encuadra una estructura y la explica."""

    KIND = LearningKind.TOUR

    class Meta:
        db_table = "guided_tours"
        verbose_name = _("guided tour")
        verbose_name_plural = _("guided tours")


class TourStop(TimeStampedModel):
    tour = models.ForeignKey(
        GuidedTour, on_delete=models.CASCADE, related_name="stops", verbose_name=_("tour")
    )
    order = models.PositiveSmallIntegerField(_("order"), default=0)
    structure = models.ForeignKey(
        AnatomicalStructure,
        on_delete=models.PROTECT,
        related_name="tour_stops",
        verbose_name=_("structure"),
    )
    title_es = models.CharField(
        _("title (Spanish)"),
        max_length=200,
        blank=True,
        help_text=_("Empty = the name of the structure."),
    )
    title_en = models.CharField(_("title (English)"), max_length=200, blank=True)
    body_es = models.TextField(_("text (Spanish)"))
    body_en = models.TextField(_("text (English)"), blank=True)
    scene = scene_field()

    class Meta:
        db_table = "tour_stops"
        ordering = ["order", "id"]
        verbose_name = _("tour stop")
        verbose_name_plural = _("tour stops")

    def __str__(self) -> str:
        return self.title_es or str(self.structure)


class DissectionGuide(LearningItem):
    """Disección guiada: el orden de los pasos es contenido que valida el revisor académico."""

    KIND = LearningKind.DISSECTION

    class Meta:
        db_table = "dissection_guides"
        verbose_name = _("guided dissection")
        verbose_name_plural = _("guided dissections")


class DissectionStep(TimeStampedModel):
    guide = models.ForeignKey(
        DissectionGuide,
        on_delete=models.CASCADE,
        related_name="steps",
        verbose_name=_("guided dissection"),
    )
    order = models.PositiveSmallIntegerField(_("order"), default=0)
    title_es = models.CharField(_("title (Spanish)"), max_length=200)
    title_en = models.CharField(_("title (English)"), max_length=200, blank=True)
    instructions_es = models.TextField(_("instructions (Spanish)"))
    instructions_en = models.TextField(_("instructions (English)"), blank=True)
    remove = models.ManyToManyField(
        AnatomicalStructure,
        related_name="removed_in_dissection_steps",
        blank=True,
        db_table="dissection_step_removals",
        verbose_name=_("structures removed in this step"),
        help_text=_("They stay hidden in the following steps."),
    )
    identify = models.ManyToManyField(
        AnatomicalStructure,
        related_name="identified_in_dissection_steps",
        blank=True,
        db_table="dissection_step_identifications",
        verbose_name=_("structures to identify"),
    )
    scene = scene_field()

    class Meta:
        db_table = "dissection_steps"
        ordering = ["order", "id"]
        verbose_name = _("dissection step")
        verbose_name_plural = _("dissection steps")

    def __str__(self) -> str:
        return self.title_es


OPTION_LETTERS = ("a", "b", "c", "d", "e")


class ClinicalCase(LearningItem):
    """Caso clínico: una presentación y preguntas de opción múltiple con su explicación.

    Es contenido redactado: pasa por el flujo editorial y la revisión académica como las demás
    actividades; las respuestas solo se revelan al resolverlo en el laboratorio de evaluación.
    """

    KIND = LearningKind.CASE

    presentation_es = models.TextField(
        _("clinical presentation (Spanish)"),
        blank=True,
        help_text=_("The case as the student reads it: history, examination and findings."),
    )
    presentation_en = models.TextField(_("clinical presentation (English)"), blank=True)

    class Meta:
        db_table = "clinical_cases"
        verbose_name = _("clinical case")
        verbose_name_plural = _("clinical cases")


class ClinicalQuestion(TimeStampedModel):
    """Pregunta de un caso clínico (clinical_questions): de tres a cinco opciones, una correcta."""

    case = models.ForeignKey(
        ClinicalCase,
        on_delete=models.CASCADE,
        related_name="questions",
        verbose_name=_("clinical case"),
    )
    order = models.PositiveSmallIntegerField(_("order"), default=0)
    prompt_es = models.TextField(_("question (Spanish)"))
    prompt_en = models.TextField(_("question (English)"), blank=True)
    option_a_es = models.CharField(_("option A (Spanish)"), max_length=300, blank=True)
    option_a_en = models.CharField(_("option A (English)"), max_length=300, blank=True)
    option_b_es = models.CharField(_("option B (Spanish)"), max_length=300, blank=True)
    option_b_en = models.CharField(_("option B (English)"), max_length=300, blank=True)
    option_c_es = models.CharField(_("option C (Spanish)"), max_length=300, blank=True)
    option_c_en = models.CharField(_("option C (English)"), max_length=300, blank=True)
    option_d_es = models.CharField(_("option D (Spanish)"), max_length=300, blank=True)
    option_d_en = models.CharField(_("option D (English)"), max_length=300, blank=True)
    option_e_es = models.CharField(_("option E (Spanish)"), max_length=300, blank=True)
    option_e_en = models.CharField(_("option E (English)"), max_length=300, blank=True)
    correct_option = models.CharField(
        _("correct option"),
        max_length=1,
        choices=[(letter, letter.upper()) for letter in OPTION_LETTERS],
    )
    explanation_es = models.TextField(_("explanation (Spanish)"))
    explanation_en = models.TextField(_("explanation (English)"), blank=True)
    structure = models.ForeignKey(
        AnatomicalStructure,
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="clinical_questions",
        verbose_name=_("structure asked about"),
        help_text=_("Optional: links the question to its card and counts for its mastery."),
    )

    class Meta:
        db_table = "clinical_questions"
        ordering = ["order", "id"]
        verbose_name = _("clinical case question")
        verbose_name_plural = _("clinical case questions")

    def __str__(self) -> str:
        return self.prompt_es[:80]

    def filled_options(self) -> list[str]:
        """Letras de las opciones con texto en español, en orden."""
        return [letter for letter in OPTION_LETTERS if getattr(self, f"option_{letter}_es").strip()]


class LearningItemStructure(models.Model):
    """Estructura clave de una actividad: la enlaza desde la ficha («contenido relacionado»)."""

    item = models.ForeignKey(LearningItem, on_delete=models.CASCADE, related_name="structure_links")
    structure = models.ForeignKey(
        AnatomicalStructure,
        on_delete=models.PROTECT,
        related_name="learning_item_links",
        verbose_name=_("structure"),
    )
    order = models.PositiveSmallIntegerField(_("order"), default=0)

    class Meta:
        db_table = "learning_item_structures"
        ordering = ["order", "id"]
        verbose_name = _("key structure")
        verbose_name_plural = _("key structures")
        constraints = [
            models.UniqueConstraint(
                fields=["item", "structure"], name="learning_item_structures_unique"
            ),
        ]

    def __str__(self) -> str:
        return f"{self.item} · {self.structure}"


class LearningCitation(TimeStampedModel):
    item = models.ForeignKey(LearningItem, on_delete=models.CASCADE, related_name="citations")
    source = models.ForeignKey(
        "references.BibliographicSource",
        on_delete=models.PROTECT,
        related_name="learning_citations",
        verbose_name=_("source"),
    )
    locator = models.CharField(
        _("location in the source"),
        max_length=120,
        blank=True,
        help_text=_("Pages, chapter or section."),
    )
    order = models.PositiveSmallIntegerField(_("order"), default=0)

    class Meta:
        db_table = "learning_citations"
        ordering = ["order", "id"]
        verbose_name = _("citation")
        verbose_name_plural = _("citations")

    def __str__(self) -> str:
        return f"{self.item} · {self.source}"


class PublishedLearningItem(PublishedReviewState):
    """Modelo de lectura: la última versión publicada de cada actividad (solo la publicación
    lo escribe; la API pública solo lee de aquí)."""

    item = models.OneToOneField(
        LearningItem, primary_key=True, on_delete=models.CASCADE, related_name="published"
    )
    kind = models.CharField(max_length=12, choices=LearningKind.choices)
    slug = models.SlugField(max_length=80, unique=True)
    version = models.PositiveIntegerField()
    title_es = models.CharField(max_length=200)
    title_en = models.CharField(max_length=200, blank=True)
    level = models.CharField(max_length=12, choices=LearningLevel.choices)
    estimated_minutes = models.PositiveSmallIntegerField()
    access = models.CharField(
        max_length=8, choices=LearningAccess.choices, default=LearningAccess.FREE
    )
    region_code = models.CharField(max_length=64, blank=True)
    asset_id = models.UUIDField(null=True, blank=True)
    # Estructuras clave y todas las que aparecen en los pasos y escenas.
    structure_ids = ArrayField(models.UUIDField(), default=list, blank=True)
    step_count = models.PositiveSmallIntegerField(default=0)
    search_text = models.TextField(blank=True)
    data = models.JSONField()
    is_fictitious = models.BooleanField(default=False)
    published_at = models.DateTimeField()

    class Meta:
        db_table = "published_learning_items"
        ordering = ["title_es"]
        indexes = [
            models.Index(fields=["kind"], name="published_learning_kind_idx"),
            models.Index(fields=["region_code"], name="published_learning_region_idx"),
            GinIndex(fields=["structure_ids"], name="published_learning_struct_gin"),
            GinIndex(
                fields=["search_text"],
                opclasses=["gin_trgm_ops"],
                name="published_learning_trgm",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.kind} · {self.slug} (v{self.version})"
