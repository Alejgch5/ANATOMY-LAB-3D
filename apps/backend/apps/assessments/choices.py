"""Enumeraciones del laboratorio de evaluación (ADR 0040)."""

from django.db import models
from django.utils.translation import gettext_lazy as _


class QuestionKind(models.TextChoices):
    """Tipos de pregunta. Todos salen de datos publicados; ninguno se redacta a mano."""

    SYSTEM = "SYSTEM", _("System of a structure")
    REGION = "REGION", _("Region of a structure")
    RELATION = "RELATION", _("Anatomical relationship")
    IDENTIFY_3D = "IDENTIFY_3D", _("Identify in the 3D model")
    SPOTTER = "SPOTTER", _("Spotter (name the highlighted structure)")
    # Preguntas redactadas de un caso clínico publicado (no se generan).
    CLINICAL = "CLINICAL", _("Clinical case")


# Preguntas que se contestan en el visor 3D: necesitan un modelo aprobado.
MODEL_KINDS = frozenset({QuestionKind.IDENTIFY_3D, QuestionKind.SPOTTER})
# Preguntas de opción múltiple.
CHOICE_KINDS = frozenset(
    {QuestionKind.SYSTEM, QuestionKind.REGION, QuestionKind.RELATION, QuestionKind.CLINICAL}
)
# Preguntas que se generan desde el contenido publicado (evaluaciones y práctica libre).
GENERATED_KINDS = frozenset(set(QuestionKind) - {QuestionKind.CLINICAL})


class AssessmentMode(models.TextChoices):
    PRACTICE = "PRACTICE", _("Practice (feedback after each answer)")
    EXAM = "EXAM", _("Exam (feedback at the end)")


class AssessmentScope(models.TextChoices):
    """Dónde se usa una evaluación (ADR 0046)."""

    # Configurada por el equipo editorial: aparece en el laboratorio cuando se publica.
    PUBLIC = "PUBLIC", _("Public (assessment lab)")
    # Configurada por un docente para su curso: solo la empiezan sus estudiantes desde el curso.
    COURSE = "COURSE", _("Course")


class AttemptStatus(models.TextChoices):
    IN_PROGRESS = "IN_PROGRESS", _("In progress")
    FINISHED = "FINISHED", _("Finished")
    EXPIRED = "EXPIRED", _("Time is up")
