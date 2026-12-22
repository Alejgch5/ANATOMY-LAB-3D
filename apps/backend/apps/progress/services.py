"""Casos de uso del progreso (ADR 0031). Solo trabajan con actividades publicadas.

Las recomendaciones son reglas explicables, no un modelo opaco: cada una lleva su motivo.
"""

from typing import Any

from django.db import transaction
from django.db.models import Case, IntegerField, Value, When
from django.utils import timezone

from apps.anatomy.api.filters import region_with_descendants
from apps.learning.access import can_follow  # noqa: F401 (la usan la API y la sincronización)
from apps.learning.choices import LearningKind, LearningLevel
from apps.learning.models import PublishedLearningItem
from apps.learning.scenes import scene_structure_ids

from .models import LearningProgress, MasteryLevel, ProgressStatus, StructureMastery

RECOMMENDATION_LIMIT = 5
# Respuestas correctas seguidas para que una estructura pase a «dominada» (ADR 0040).
MASTERY_STREAK = 3
LEVEL_ORDER = Case(
    *(When(level=level, then=Value(index)) for index, level in enumerate(LearningLevel.values)),
    output_field=IntegerField(),
)


class StepOutOfRangeError(Exception):
    """El paso no existe en la versión publicada de la actividad."""


def _step_structures(published: PublishedLearningItem, position: int) -> set[str]:
    step = published.data["steps"][position]
    ids = scene_structure_ids(step.get("scene"))
    if step.get("structure"):
        ids.add(step["structure"]["id"])
    ids.update(ref["id"] for ref in step.get("identify", []))
    return ids


def _mark_seen(user: Any, structure_ids: set[str], now) -> None:
    for structure_id in sorted(structure_ids):
        mastery, created = StructureMastery.objects.get_or_create(
            user=user,
            structure_id=structure_id,
            defaults={"first_seen_at": now, "last_seen_at": now},
        )
        if not created:
            # Un evento sincronizado puede ser anterior a lo ya registrado: nunca hacia atrás.
            StructureMastery.objects.filter(pk=mastery.pk, last_seen_at__lt=now).update(
                last_seen_at=now
            )


def _mark_studied(user: Any, published: PublishedLearningItem, now) -> None:
    for ref in published.data["structures"]:
        mastery, _created = StructureMastery.objects.get_or_create(
            user=user,
            structure_id=ref["id"],
            defaults={"first_seen_at": now, "last_seen_at": now},
        )
        if mastery.level != MasteryLevel.MASTERED:
            mastery.level = MasteryLevel.STUDIED
        mastery.times_studied += 1
        mastery.studied_at = now
        mastery.last_seen_at = max(mastery.last_seen_at, now)
        mastery.save(update_fields=["level", "times_studied", "studied_at", "last_seen_at"])


def record_assessment(user: Any, structure_id: Any, correct: bool, now) -> StructureMastery:
    """Respuesta definitiva sobre una estructura en el laboratorio de evaluación.

    Con ``MASTERY_STREAK`` respuestas correctas seguidas pasa a «dominada»; un fallo la devuelve
    a su nivel anterior (estudiada si completó alguna actividad que la tenía como clave; si no,
    vista).
    """
    mastery, _created = StructureMastery.objects.select_for_update().get_or_create(
        user=user,
        structure_id=structure_id,
        defaults={"first_seen_at": now, "last_seen_at": now},
    )
    mastery.times_assessed += 1
    mastery.last_assessed_at = now
    if correct:
        mastery.times_correct += 1
        mastery.correct_streak += 1
        if mastery.correct_streak >= MASTERY_STREAK and mastery.level != MasteryLevel.MASTERED:
            mastery.level = MasteryLevel.MASTERED
            mastery.mastered_at = now
    else:
        mastery.correct_streak = 0
        if mastery.level == MasteryLevel.MASTERED:
            mastery.level = MasteryLevel.STUDIED if mastery.times_studied else MasteryLevel.SEEN
    mastery.save()
    return mastery


def _entry(user: Any, published: PublishedLearningItem, now) -> LearningProgress:
    entry, _created = LearningProgress.objects.select_for_update().get_or_create(
        user=user,
        item_id=published.item_id,
        defaults={
            "item_version": published.version,
            "started_at": now,
            "last_activity_at": now,
        },
    )
    return entry


@transaction.atomic
def record_step(
    user: Any, published: PublishedLearningItem, position: int, now=None
) -> LearningProgress:
    """El usuario está en el paso ``position`` (0 = el primero) y lo ha visto.

    ``now`` es el momento en que ocurrió (por defecto, ahora; la app móvil lo envía con el
    progreso hecho sin conexión, ADR 0043).
    """
    if not 0 <= position < published.step_count:
        raise StepOutOfRangeError(position)
    now = now or timezone.now()
    entry = _entry(user, published, now)
    entry.position = position
    if position not in entry.completed_steps:
        entry.completed_steps = sorted({*entry.completed_steps, position})
    entry.item_version = published.version
    entry.last_activity_at = max(entry.last_activity_at, now)
    entry.save()
    _mark_seen(user, _step_structures(published, position), now)
    return entry


@transaction.atomic
def complete(user: Any, published: PublishedLearningItem, now=None) -> LearningProgress:
    """Marca la actividad como completada; sus estructuras clave pasan a «estudiadas».

    Es idempotente mientras no se reinicie la actividad. ``now``, como en ``record_step``.
    """
    now = now or timezone.now()
    entry = _entry(user, published, now)
    if entry.status == ProgressStatus.COMPLETED:
        return entry
    entry.status = ProgressStatus.COMPLETED
    entry.completed_at = now
    entry.last_activity_at = max(entry.last_activity_at, now)
    entry.completion_count += 1
    entry.item_version = published.version
    entry.save()
    _mark_studied(user, published, now)
    return entry


@transaction.atomic
def restart(user: Any, published: PublishedLearningItem) -> LearningProgress | None:
    """Vuelve al primer paso. Conserva cuántas veces se completó y cuándo."""
    entry = (
        LearningProgress.objects.select_for_update()
        .filter(user=user, item_id=published.item_id)
        .first()
    )
    if entry is None:
        return None
    entry.status = ProgressStatus.IN_PROGRESS
    entry.position = 0
    entry.completed_steps = []
    entry.last_activity_at = timezone.now()
    entry.save()
    return entry


def recommendations(user: Any) -> list[tuple[PublishedLearningItem, str]]:
    """Actividades sin empezar, con su motivo, por este orden:

    1. ``SAME_REGION``: de la región (o sus subregiones) de la última actividad del usuario;
    2. ``RELATED_STRUCTURES``: comparten estructuras con lo que ya ha estudiado;
    3. ``NEW``: el resto, de lo introductorio a lo avanzado.
    """
    started = LearningProgress.objects.filter(user=user).values_list("item_id", flat=True)
    candidates = PublishedLearningItem.objects.exclude(item_id__in=started).order_by(
        LEVEL_ORDER, "title_es"
    )
    chosen: list[tuple[PublishedLearningItem, str]] = []

    def add(queryset, reason: str) -> None:
        taken = [item.item_id for item, _reason in chosen]
        for item in queryset.exclude(item_id__in=taken)[: RECOMMENDATION_LIMIT - len(chosen)]:
            chosen.append((item, reason))

    last = (
        LearningProgress.objects.filter(user=user, item__published__isnull=False)
        .select_related("item__published")
        .first()
    )
    if last and last.item.published.region_code:
        regions = region_with_descendants(last.item.published.region_code)
        add(candidates.filter(region_code__in=regions), "SAME_REGION")
    studied = list(
        StructureMastery.objects.filter(user=user, level=MasteryLevel.STUDIED).values_list(
            "structure_id", flat=True
        )
    )
    if studied and len(chosen) < RECOMMENDATION_LIMIT:
        add(candidates.filter(structure_ids__overlap=studied), "RELATED_STRUCTURES")
    if len(chosen) < RECOMMENDATION_LIMIT:
        add(candidates, "NEW")
    return chosen


def dashboard(user: Any) -> dict[str, Any]:
    entries = list(
        LearningProgress.objects.filter(user=user, item__published__isnull=False).select_related(
            "item__published"
        )
    )
    totals = {
        kind: {
            "available": PublishedLearningItem.objects.filter(kind=kind).count(),
            "in_progress": 0,
            "completed": 0,
        }
        for kind in LearningKind.values
    }
    for entry in entries:
        bucket = totals[entry.item.published.kind]
        bucket["completed" if entry.status == ProgressStatus.COMPLETED else "in_progress"] += 1
    mastery = StructureMastery.objects.filter(user=user)
    return {
        "totals": totals,
        "structures": {
            "seen": mastery.filter(level=MasteryLevel.SEEN).count(),
            "studied": mastery.filter(level=MasteryLevel.STUDIED).count(),
            "mastered": mastery.filter(level=MasteryLevel.MASTERED).count(),
        },
        "continue": [e for e in entries if e.status == ProgressStatus.IN_PROGRESS][:5],
        "recent": sorted(
            (e for e in entries if e.status == ProgressStatus.COMPLETED),
            key=lambda entry: entry.completed_at,
            reverse=True,
        )[:5],
        "recommendations": recommendations(user),
    }
