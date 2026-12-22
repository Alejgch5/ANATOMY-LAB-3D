from django.db import models
from django.utils.translation import gettext_lazy as _


class LearningKind(models.TextChoices):
    """Tipos de actividad didáctica (Fase 5, ADR 0029)."""

    LESSON = "LESSON", _("Lesson")
    TOUR = "TOUR", _("Guided tour")
    DISSECTION = "DISSECTION", _("Guided dissection")
    # Fase 6 (ADR 0040): caso clínico con preguntas que se resuelven en el laboratorio.
    CASE = "CASE", _("Clinical case")


class LearningAccess(models.TextChoices):
    """Quién puede seguir la actividad (ADR 0048). El contenido anatómico nunca es Plus."""

    FREE = "FREE", _("Free (everyone)")
    PLUS = "PLUS", _("Plus plan")


class LearningLevel(models.TextChoices):
    INTRODUCTORY = "INTRODUCTORY", _("Introductory")
    INTERMEDIATE = "INTERMEDIATE", _("Intermediate")
    ADVANCED = "ADVANCED", _("Advanced")


class CameraView(models.TextChoices):
    """Vistas predefinidas del visor (packages/viewer-core, CameraView)."""

    ANTERIOR = "ANTERIOR", _("Anterior")
    POSTERIOR = "POSTERIOR", _("Posterior")
    LEFT = "LEFT", _("Left lateral")
    RIGHT = "RIGHT", _("Right lateral")
    SUPERIOR = "SUPERIOR", _("Superior")
    INFERIOR = "INFERIOR", _("Inferior")
