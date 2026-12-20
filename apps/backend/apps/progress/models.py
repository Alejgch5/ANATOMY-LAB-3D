"""Progreso del estudiante (Fase 5, seguimiento básico; ADR 0031).

- ``LearningProgress`` (learning_progress): por usuario y actividad, el paso actual, los
  pasos completados y cuántas veces la completó.
- ``StructureMastery`` (structure_mastery): por usuario y estructura, si la ha visto en un
  paso, la ha estudiado (estructura clave de una actividad completada) o la domina (sus tres
  últimas respuestas en el laboratorio de evaluación son correctas; ADR 0040).

Son datos personales: solo los consulta su titular (y, en la Fase 8, sus docentes).
"""

import uuid

from django.conf import settings
from django.contrib.postgres.fields import ArrayField
from django.db import models
from django.utils.translation import gettext_lazy as _

from apps.anatomy.models import AnatomicalStructure
from apps.learning.models import LearningItem


class ProgressStatus(models.TextChoices):
    IN_PROGRESS = "IN_PROGRESS", _("In progress")
    COMPLETED = "COMPLETED", _("Completed")


class MasteryLevel(models.TextChoices):
    SEEN = "SEEN", _("Seen")
    STUDIED = "STUDIED", _("Studied")
    MASTERED = "MASTERED", _("Mastered")


class LearningProgress(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="learning_progress",
        verbose_name=_("user"),
    )
    item = models.ForeignKey(
        LearningItem,
        on_delete=models.CASCADE,
        related_name="progress_entries",
        verbose_name=_("learning activity"),
    )
    status = models.CharField(
        _("status"),
        max_length=12,
        choices=ProgressStatus.choices,
        default=ProgressStatus.IN_PROGRESS,
    )
    position = models.PositiveSmallIntegerField(_("current step"), default=0)
    completed_steps = ArrayField(
        models.PositiveSmallIntegerField(), default=list, blank=True, verbose_name=_("steps done")
    )
    item_version = models.PositiveIntegerField(_("version followed"))
    completion_count = models.PositiveIntegerField(_("times completed"), default=0)
    started_at = models.DateTimeField(_("started at"))
    completed_at = models.DateTimeField(_("last completed at"), null=True, blank=True)
    last_activity_at = models.DateTimeField(_("last activity"))

    class Meta:
        db_table = "learning_progress"
        ordering = ["-last_activity_at"]
        verbose_name = _("learning progress")
        verbose_name_plural = _("learning progress")
        constraints = [
            models.UniqueConstraint(fields=["user", "item"], name="learning_progress_unique"),
        ]
        indexes = [
            models.Index(fields=["user", "-last_activity_at"], name="learning_progress_recent_idx")
        ]

    def __str__(self) -> str:
        return f"{self.user} · {self.item} · {self.status}"


class StructureMastery(models.Model):
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="structure_mastery",
        verbose_name=_("user"),
    )
    structure = models.ForeignKey(
        AnatomicalStructure,
        on_delete=models.CASCADE,
        related_name="mastery",
        verbose_name=_("structure"),
    )
    level = models.CharField(
        _("level"), max_length=8, choices=MasteryLevel.choices, default=MasteryLevel.SEEN
    )
    times_studied = models.PositiveIntegerField(_("times studied"), default=0)
    first_seen_at = models.DateTimeField(_("first seen at"))
    last_seen_at = models.DateTimeField(_("last seen at"))
    studied_at = models.DateTimeField(_("last studied at"), null=True, blank=True)
    # Laboratorio de evaluación (ADR 0040).
    times_assessed = models.PositiveIntegerField(_("times assessed"), default=0)
    times_correct = models.PositiveIntegerField(_("correct answers"), default=0)
    correct_streak = models.PositiveSmallIntegerField(_("consecutive correct answers"), default=0)
    last_assessed_at = models.DateTimeField(_("last assessed at"), null=True, blank=True)
    mastered_at = models.DateTimeField(_("mastered at"), null=True, blank=True)

    class Meta:
        db_table = "structure_mastery"
        ordering = ["-last_seen_at"]
        verbose_name = _("structure studied")
        verbose_name_plural = _("structures studied")
        constraints = [
            models.UniqueConstraint(fields=["user", "structure"], name="structure_mastery_unique"),
        ]

    def __str__(self) -> str:
        return f"{self.user} · {self.structure} · {self.level}"
