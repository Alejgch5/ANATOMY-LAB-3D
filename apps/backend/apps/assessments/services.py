"""Casos de uso del laboratorio de evaluación (ADR 0040).

- Las preguntas de un intento se generan y se congelan al empezar (con la semilla del sorteo).
- El servidor corrige: la clave de corrección no sale nunca de él.
- Práctica: retroalimentación tras cada respuesta, que ya no se puede cambiar. Examen:
  retroalimentación al terminar; hasta entonces se puede cambiar la respuesta, salvo en una
  estación de spotter cuyo tiempo se ha acabado.
- El plazo del examen y el tiempo de cada estación los aplica el servidor, con un margen de
  unos segundos para la latencia de la red.
- Cada respuesta definitiva cuenta para el dominio de la estructura preguntada (progress).
"""

from __future__ import annotations

import random
import secrets
import uuid
from datetime import timedelta
from typing import Any

from django.conf import settings
from django.db import transaction
from django.db.models import Count, Max, Q
from django.utils import timezone
from django.utils.translation import gettext_lazy as _

from apps.anatomy.models import AnatomicalRegion, AnatomicalSystem, PublishedStructure
from apps.assets.models import AnatomicalAsset
from apps.learning.models import PublishedLearningItem
from apps.progress.models import MasteryLevel, StructureMastery
from apps.progress.services import record_assessment

from . import generation
from .choices import CHOICE_KINDS, AssessmentMode, AttemptStatus, QuestionKind
from .models import Assessment, Attempt, AttemptItem
from .normalize import matches

GRACE = timedelta(seconds=5)
FREQUENT_ERRORS = 10
RECENT_ATTEMPTS = 5
MAX_TEXT_ANSWER = 255


class AssessmentError(Exception):
    """Error de un caso de uso, con un código estable para el cliente."""

    def __init__(self, code: str, message: Any, field: str | None = None):
        super().__init__(str(message))
        self.code = code
        self.message = message
        self.field = field


class NotEnoughContentError(AssessmentError):
    def __init__(self) -> None:
        super().__init__(
            "not_enough_content",
            _("There is not enough published content to generate questions with these settings."),
        )


class AttemptClosedError(AssessmentError):
    def __init__(self) -> None:
        super().__init__("attempt_closed", _("This attempt has already finished."))


class AlreadyAnsweredError(AssessmentError):
    def __init__(self) -> None:
        super().__init__("already_answered", _("This question has already been answered."))


class StationClosedError(AssessmentError):
    def __init__(self) -> None:
        super().__init__("station_closed", _("The time for this station is over."))


# --- Empezar --------------------------------------------------------------------------------


def settings_of(assessment: Assessment) -> dict[str, Any]:
    return {
        "kinds": list(assessment.kinds),
        "system_codes": list(assessment.system_codes),
        "region_codes": list(assessment.region_codes),
        "asset": assessment.asset,
        "question_count": assessment.question_count,
        "mode": assessment.mode,
        "time_limit_minutes": assessment.time_limit_minutes,
        "station_seconds": assessment.station_seconds,
        "passing_percent": assessment.passing_percent,
        "fictitious": assessment.is_fictitious,
    }


def start(
    user: Any,
    options: dict[str, Any],
    assessment: Assessment | None = None,
    seed: int | None = None,
    *,
    deadline_cap: Any = None,
    results_available_at: Any = None,
) -> Attempt:
    """Genera las preguntas y abre el intento.

    ``options`` son los ajustes ya validados (de una evaluación con ``settings_of`` o de una
    práctica libre): tipos, alcance, modelo, número de preguntas, modo, tiempos y umbral.
    Las evaluaciones de un curso (ADR 0046) limitan el plazo con la fecha límite de su elemento
    (``deadline_cap``) y pueden ocultar los resultados hasta una hora
    (``results_available_at``).
    """
    asset: AnatomicalAsset | None = options.get("asset")
    fictitious = asset.is_fictitious if asset else bool(options.get("fictitious"))
    scope = generation.Scope(
        kinds=tuple(options["kinds"]),
        system_codes=tuple(options.get("system_codes") or ()),
        region_codes=tuple(options.get("region_codes") or ()),
        asset_id=str(asset.id) if asset else None,
        asset_title=asset.title if asset else "",
        fictitious=fictitious,
    )
    seed = secrets.randbelow(2**31) if seed is None else seed
    # Sorteo reproducible a partir de la semilla (que sí sale de secrets): no protege nada.
    rng = random.Random(seed)  # noqa: S311
    questions = generation.generate(scope, options["question_count"], rng)
    if not questions:
        raise NotEnoughContentError
    now = timezone.now()
    time_limit = options.get("time_limit_minutes")
    station_seconds = options.get("station_seconds")
    deadline = now + timedelta(minutes=time_limit) if time_limit else None
    if deadline_cap is not None:
        deadline = min(deadline, deadline_cap) if deadline else deadline_cap
    with transaction.atomic():
        attempt = Attempt.objects.create(
            user=user,
            assessment=assessment,
            mode=options["mode"],
            settings={
                "kinds": list(scope.kinds),
                "system_codes": list(scope.system_codes),
                "region_codes": list(scope.region_codes),
                "question_count": options["question_count"],
                "time_limit_minutes": time_limit,
                "station_seconds": station_seconds,
                "passing_percent": options.get("passing_percent"),
            },
            asset=asset,
            seed=seed,
            question_count=len(questions),
            passing_percent=options.get("passing_percent"),
            started_at=now,
            deadline=deadline,
            results_available_at=results_available_at,
            is_fictitious=fictitious,
        )
        AttemptItem.objects.bulk_create(
            AttemptItem(
                attempt=attempt,
                position=position,
                kind=question.kind,
                subject_id=question.subject,
                relationship_id=question.relation,
                prompt=question.prompt,
                options=question.options,
                highlight=question.highlight,
                answer_key=question.answer_key,
                feedback=question.feedback,
                system_codes=list(question.systems),
                region_codes=list(question.regions),
                academic_status=question.academic_status,
                station_seconds=station_seconds if question.kind == QuestionKind.SPOTTER else None,
            )
            for position, question in enumerate(questions)
        )
    return attempt


def _case_sources(snapshot: dict[str, Any]) -> list[dict[str, str]]:
    return [
        {
            "title": citation.get("title", ""),
            "citation": citation.get("citation", ""),
            "locator": citation.get("locator") or "",
            "scope": "",
            "url": citation.get("url")
            or (f"https://doi.org/{citation['doi']}" if citation.get("doi") else ""),
        }
        for citation in snapshot.get("citations", [])
    ]


def start_case(user: Any, published: PublishedLearningItem) -> Attempt:
    """Abre un intento con las preguntas redactadas de un caso clínico publicado.

    Se resuelve en práctica: cada respuesta trae la explicación del caso y sus fuentes.
    """
    snapshot = published.data
    questions = snapshot.get("questions", [])
    if not questions:
        raise NotEnoughContentError
    subjects = [question["structure"]["id"] for question in questions if question["structure"]]
    classification = {
        str(pk): (systems, regions)
        for pk, systems, regions in PublishedStructure.objects.filter(
            structure_id__in=subjects
        ).values_list("structure_id", "system_codes", "region_codes")
    }
    sources = _case_sources(snapshot)
    now = timezone.now()
    with transaction.atomic():
        attempt = Attempt.objects.create(
            user=user,
            case_id=published.item_id,
            mode=AssessmentMode.PRACTICE,
            settings={
                "kinds": [QuestionKind.CLINICAL],
                "system_codes": [],
                "region_codes": [],
                "question_count": len(questions),
                "time_limit_minutes": None,
                "station_seconds": None,
                "passing_percent": None,
            },
            seed=0,
            question_count=len(questions),
            started_at=now,
            is_fictitious=published.is_fictitious,
        )
        items = []
        for position, question in enumerate(questions):
            structure = question["structure"]
            systems, regions = (
                classification.get(structure["id"], ([], [])) if structure else ([], [])
            )
            items.append(
                AttemptItem(
                    attempt=attempt,
                    position=position,
                    kind=QuestionKind.CLINICAL,
                    subject_id=structure["id"] if structure else None,
                    prompt=question["prompt"],
                    options=[
                        {"id": option["id"], "label": option["text"]}
                        for option in question["options"]
                    ],
                    answer_key={"options": [question["answer"]]},
                    feedback={
                        "correct_options": [question["answer"]],
                        "structures": [structure] if structure else [],
                        "explanation": question["explanation"],
                        "sources": sources,
                    },
                    system_codes=list(systems),
                    region_codes=list(regions),
                    academic_status=published.academic_status,
                )
            )
        AttemptItem.objects.bulk_create(items)
    return attempt


# --- Intento en curso ----------------------------------------------------------------------


def _locked(user: Any, attempt_id: Any) -> Attempt:
    return Attempt.objects.select_for_update().get(pk=attempt_id, user=user)


def _record_mastery(user: Any, items: list[AttemptItem], now) -> None:
    for item in items:
        if item.subject_id and item.is_correct is not None:
            record_assessment(user, item.subject_id, item.is_correct, now)


def _close(attempt: Attempt, status: str, now) -> None:
    attempt.status = status
    attempt.finished_at = now
    attempt.correct_count = attempt.items.filter(is_correct=True).count()
    fields = ["status", "finished_at", "correct_count"]
    if attempt.mode == AssessmentMode.EXAM:
        if attempt.results_hidden(now):
            # Se registra al poder verse los resultados (release_results).
            attempt.mastery_pending = True
            fields.append("mastery_pending")
        else:
            _record_mastery(
                attempt.user, list(attempt.items.filter(answered_at__isnull=False)), now
            )
    attempt.save(update_fields=fields)


def release_results(now=None) -> int:
    """Registra el dominio de los exámenes cuyos resultados ya se pueden ver.

    Lo ejecuta periódicamente la tarea ``assessments.release_results``. Devuelve cuántos
    intentos ha liberado.
    """
    now = now or timezone.now()
    released = 0
    pending = Attempt.objects.filter(mastery_pending=True, results_available_at__lte=now)
    for attempt_id in pending.values_list("id", flat=True):
        with transaction.atomic():
            attempt = Attempt.objects.select_for_update().get(pk=attempt_id)
            if not attempt.mastery_pending:
                continue
            _record_mastery(
                attempt.user, list(attempt.items.filter(answered_at__isnull=False)), now
            )
            attempt.mastery_pending = False
            attempt.save(update_fields=["mastery_pending"])
            released += 1
    return released


def refresh(attempt: Attempt, now=None) -> Attempt:
    """Cierra el intento si se acabó su tiempo (con el margen de la red)."""
    now = now or timezone.now()
    if (
        attempt.status == AttemptStatus.IN_PROGRESS
        and attempt.deadline
        and now > attempt.deadline + GRACE
    ):
        _close(attempt, AttemptStatus.EXPIRED, now)
    return attempt


@transaction.atomic
def get_attempt(user: Any, attempt_id: Any) -> Attempt:
    return refresh(_locked(user, attempt_id))


@transaction.atomic
def open_item(user: Any, attempt_id: Any, position: int) -> AttemptItem:
    """El usuario ve la pregunta: empieza a contar el tiempo de la estación."""
    attempt = refresh(_locked(user, attempt_id))
    if attempt.status != AttemptStatus.IN_PROGRESS:
        raise AttemptClosedError
    item = attempt.items.get(position=position)
    if item.opened_at is None:
        item.opened_at = timezone.now()
        item.save(update_fields=["opened_at"])
    item.attempt = attempt
    return item


def _validated_answer(item: AttemptItem, answer: dict[str, Any]) -> dict[str, Any]:
    if item.kind in CHOICE_KINDS:
        option = answer.get("option")
        if option not in {entry["id"] for entry in item.options}:
            raise AssessmentError("invalid_answer", _("Choose one of the options."), "option")
        return {"option": option}
    if item.kind == QuestionKind.IDENTIFY_3D:
        try:
            structure_id = str(uuid.UUID(str(answer.get("structure_id"))))
        except ValueError as exc:
            raise AssessmentError(
                "invalid_answer", _("Point to a structure of the model."), "structure_id"
            ) from exc
        return {"structure_id": structure_id}
    text = answer.get("text")
    if not isinstance(text, str) or len(text) > MAX_TEXT_ANSWER:
        raise AssessmentError("invalid_answer", _("Write the name of the structure."), "text")
    return {"text": text.strip()}


def grade(item: AttemptItem, answer: dict[str, Any]) -> bool:
    if item.kind in CHOICE_KINDS:
        return answer["option"] in item.answer_key["options"]
    if item.kind == QuestionKind.IDENTIFY_3D:
        return answer["structure_id"] in item.answer_key["structure_ids"]
    return matches(answer["text"], item.answer_key)


@transaction.atomic
def answer_item(user: Any, attempt_id: Any, position: int, answer: dict[str, Any]) -> AttemptItem:
    attempt = refresh(_locked(user, attempt_id))
    if attempt.status != AttemptStatus.IN_PROGRESS:
        raise AttemptClosedError
    item = attempt.items.get(position=position)
    now = timezone.now()
    if attempt.mode == AssessmentMode.PRACTICE and item.answered_at is not None:
        raise AlreadyAnsweredError
    if (
        item.station_seconds
        and item.opened_at
        and now > item.opened_at + timedelta(seconds=item.station_seconds) + GRACE
    ):
        raise StationClosedError
    value = _validated_answer(item, answer)
    first = item.answered_at is None
    item.answer = value
    item.is_correct = grade(item, value)
    item.answered_at = now
    if item.opened_at is None:
        item.opened_at = now
    item.save(update_fields=["answer", "is_correct", "answered_at", "opened_at"])
    attempt.answered_count += int(first)
    attempt.correct_count = attempt.items.filter(is_correct=True).count()
    attempt.save(update_fields=["answered_count", "correct_count"])
    if attempt.mode == AssessmentMode.PRACTICE:
        _record_mastery(user, [item], now)
    item.attempt = attempt
    return item


@transaction.atomic
def finish(user: Any, attempt_id: Any) -> Attempt:
    attempt = refresh(_locked(user, attempt_id))
    if attempt.status == AttemptStatus.IN_PROGRESS:
        _close(attempt, AttemptStatus.FINISHED, timezone.now())
    return attempt


def feedback_visible(item: AttemptItem) -> bool:
    attempt = item.attempt
    if attempt.results_hidden():
        return False
    if attempt.status != AttemptStatus.IN_PROGRESS:
        return True
    return attempt.mode == AssessmentMode.PRACTICE and item.answered_at is not None


# --- Estadísticas --------------------------------------------------------------------------


def counted_items(user: Any):
    """Respuestas que cuentan: las de práctica y las de exámenes ya terminados.

    No cuentan las de los exámenes cuyos resultados todavía no se pueden ver (ADR 0046).
    """
    return (
        AttemptItem.objects.filter(attempt__user=user, answered_at__isnull=False)
        .filter(
            Q(attempt__mode=AssessmentMode.PRACTICE) | ~Q(attempt__status=AttemptStatus.IN_PROGRESS)
        )
        .exclude(attempt__results_available_at__gt=timezone.now())
    )


def _named_counts(
    rows: list[tuple[list[str], bool]], names: dict[str, dict[str, str]]
) -> list[dict[str, Any]]:
    totals: dict[str, list[int]] = {}
    for codes, correct in rows:
        for code in codes:
            entry = totals.setdefault(code, [0, 0])
            entry[0] += 1
            entry[1] += int(bool(correct))
    ordered = [code for code in names if code in totals]
    ordered += sorted(code for code in totals if code not in names)
    return [
        {
            "key": code,
            "name": names.get(code, {"es": code, "en": code}),
            "answered": totals[code][0],
            "correct": totals[code][1],
        }
        for code in ordered
    ]


def statistics(user: Any, advanced: bool = True) -> dict[str, Any]:
    """Estadísticas del usuario. Sin ``advanced`` (plan Free), sin sistema, región ni errores
    frecuentes: son del plan Plus (ADR 0048)."""
    items = counted_items(user)
    answered = items.count()
    correct = items.filter(is_correct=True).count()
    by_kind = {
        row["kind"]: row
        for row in items.values("kind").annotate(
            answered=Count("id"), correct=Count("id", filter=Q(is_correct=True))
        )
    }
    rows = list(items.values_list("system_codes", "region_codes", "is_correct")) if advanced else []
    systems = {
        code: {"es": name_es, "en": name_en}
        for code, name_es, name_en in AnatomicalSystem.objects.order_by(
            "display_order", "code"
        ).values_list("code", "name_es", "name_en")
    }
    regions = {
        code: {"es": name_es, "en": name_en}
        for code, name_es, name_en in AnatomicalRegion.objects.order_by(
            "display_order", "code"
        ).values_list("code", "name_es", "name_en")
    }
    errors = (
        []
        if not advanced
        else list(
            items.filter(is_correct=False, subject__isnull=False)
            .values("subject")
            .annotate(errors=Count("id"), last_error_at=Max("answered_at"))
            .order_by("-errors", "-last_error_at")[:FREQUENT_ERRORS]
        )
    )
    published = PublishedStructure.objects.in_bulk([row["subject"] for row in errors])
    attempts = Attempt.objects.filter(user=user)
    mastery = StructureMastery.objects.filter(user=user)
    return {
        "attempts": {
            status.lower(): attempts.filter(status=status).count()
            for status in AttemptStatus.values
        },
        "answered": answered,
        "correct": correct,
        "accuracy_percent": round(100 * correct / answered, 1) if answered else None,
        "by_kind": [
            {
                "key": kind,
                "answered": by_kind[kind]["answered"],
                "correct": by_kind[kind]["correct"],
            }
            for kind in QuestionKind.values
            if kind in by_kind
        ],
        "advanced_locked": not advanced,
        "by_system": _named_counts([(row[0], row[2]) for row in rows], systems),
        "by_region": _named_counts([(row[1], row[2]) for row in rows], regions),
        "frequent_errors": [
            {
                "structure": _ref(row["subject"], published.get(row["subject"])),
                "errors": row["errors"],
                "last_error_at": row["last_error_at"],
            }
            for row in errors
        ],
        "mastery": {
            level.lower(): mastery.filter(level=level).count() for level in MasteryLevel.values
        },
        "recent": list(
            attempts.exclude(status=AttemptStatus.IN_PROGRESS)
            .select_related("assessment", "asset")
            .order_by("-finished_at")[:RECENT_ATTEMPTS]
        ),
    }


def _ref(pk: Any, published: PublishedStructure | None) -> dict[str, Any]:
    return {
        "id": str(pk),
        "code": published.code if published else "",
        "name": {"es": published.name_es, "en": published.name_en}
        if published
        else {"es": "", "en": ""},
    }


def fictitious_allowed() -> bool:
    return bool(settings.ANATOMY_ALLOW_FICTITIOUS_CONTENT)
