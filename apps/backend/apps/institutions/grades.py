"""Calificaciones y estadísticas de los cursos y de las instituciones (ADR 0046 y 0047).

- Los docentes ven, de sus estudiantes, solo lo del curso: el progreso en sus actividades y los
  intentos de sus evaluaciones (con la puntuación aunque el estudiante aún no la vea).
- La administración institucional ve solo cifras agregadas.
- No se calcula una nota final: los pesos los decide cada docente (exportación en CSV).
"""

import csv
import io
from collections import Counter, defaultdict
from datetime import timedelta
from typing import Any

from django.db.models import Count, Q
from django.utils import timezone, translation
from django.utils.translation import gettext as _

from apps.anatomy.models import AnatomicalRegion, AnatomicalSystem, PublishedStructure
from apps.assessments.choices import AttemptStatus, QuestionKind
from apps.assessments.models import Attempt, AttemptItem
from apps.progress.models import LearningProgress, ProgressStatus

from .choices import CourseItemKind, CourseRole, CourseStatus, InstitutionRole
from .courses import item_targets
from .models import Course, CourseItem, Enrollment, Institution, Membership

NOT_STARTED = "NOT_STARTED"
FREQUENT_ERRORS = 10
ACTIVE_DAYS = 30


def course_items(course: Course) -> list[CourseItem]:
    """Elementos del curso en su orden (módulo y posición)."""
    return list(
        CourseItem.objects.filter(module__course=course)
        .select_related("module", "assessment", "activity__published")
        .prefetch_related("groups")
        .order_by("module__position", "module__created_at", "position", "created_at")
    )


def students(course: Course, group_id: Any = None) -> list[Enrollment]:
    queryset = Enrollment.objects.filter(course=course, role=CourseRole.STUDENT).select_related(
        "user", "group"
    )
    if group_id:
        queryset = queryset.filter(group_id=group_id)
    return list(queryset.order_by("user__last_name", "user__first_name", "user__email"))


def _progress_by(user_ids: list[Any], items: list[CourseItem]) -> dict[tuple[Any, Any], Any]:
    activity_ids = [item.activity_id for item in items if item.kind == CourseItemKind.ACTIVITY]
    rows = LearningProgress.objects.filter(user_id__in=user_ids, item_id__in=activity_ids)
    return {(row.user_id, row.item_id): row for row in rows}


def _attempts_by(user_ids: list[Any], items: list[CourseItem]) -> dict[tuple[Any, Any], list]:
    assessment_ids = [
        item.assessment_id for item in items if item.kind == CourseItemKind.ASSESSMENT
    ]
    result: dict[tuple[Any, Any], list[Attempt]] = defaultdict(list)
    for attempt in Attempt.objects.filter(
        user_id__in=user_ids, assessment_id__in=assessment_ids
    ).order_by("started_at"):
        result[(attempt.user_id, attempt.assessment_id)].append(attempt)
    return result


def _step_count(item: CourseItem) -> int | None:
    published = getattr(item.activity, "published", None) if item.activity_id else None
    return published.step_count if published else None


def activity_cell(item: CourseItem, progress: Any) -> dict[str, Any]:
    if progress is None:
        return {"status": NOT_STARTED, "position": None, "step_count": _step_count(item)}
    completed = progress.status == ProgressStatus.COMPLETED
    return {
        "status": progress.status,
        "position": progress.position,
        "step_count": _step_count(item),
        "completed_at": progress.completed_at if completed else None,
        "late": bool(
            completed
            and item.due_at
            and progress.completed_at
            and progress.completed_at > item.due_at
        ),
    }


def assessment_cell(item: CourseItem, attempts: list[Attempt], *, teacher: bool) -> dict[str, Any]:
    """Intentos de un estudiante en una evaluación del curso.

    Para el estudiante (``teacher=False``) se respetan los resultados ocultos hasta el cierre.
    """
    closed = [a for a in attempts if a.status != AttemptStatus.IN_PROGRESS]
    in_progress = next((a for a in attempts if a.status == AttemptStatus.IN_PROGRESS), None)
    scores = [(a.raw_score_percent if teacher else a.score_percent) for a in closed]
    known = [score for score in scores if score is not None]
    best = max(known) if known else None
    passing = item.assessment.passing_percent if item.assessment_id else None
    hidden = (not teacher) and any(a.results_hidden() for a in closed)
    return {
        "attempts": len(attempts),
        "max_attempts": item.max_attempts,
        "best_score": best,
        "passed": None if best is None or passing is None else best >= passing,
        "last_attempt_at": attempts[-1].started_at if attempts else None,
        "in_progress_attempt": str(in_progress.pk) if in_progress else None,
        "results_hidden": hidden,
        "results_available_at": item.results_available_at() if hidden else None,
    }


def item_summary(item: CourseItem) -> dict[str, Any]:
    published = getattr(item.activity, "published", None) if item.activity_id else None
    if item.kind == CourseItemKind.ACTIVITY:
        title = (
            {"es": published.title_es, "en": published.title_en or published.title_es}
            if published
            else None
        )
    else:
        title = {
            "es": item.assessment.title_es,
            "en": item.assessment.title_en or item.assessment.title_es,
        }
    return {
        "id": str(item.pk),
        "kind": item.kind,
        "module": str(item.module_id),
        "title": title,
        "due_at": item.due_at,
        "group_ids": sorted(str(group.pk) for group in item.groups.all()),
    }


def gradebook(course: Course, group_id: Any = None) -> dict[str, Any]:
    """Tabla de calificaciones: estudiantes por elementos del curso."""
    items = course_items(course)
    enrolled = students(course, group_id)
    user_ids = [enrollment.user_id for enrollment in enrolled]
    progress = _progress_by(user_ids, items)
    attempts = _attempts_by(user_ids, items)
    rows = []
    for enrollment in enrolled:
        cells = []
        done = total = 0
        for item in items:
            if not item_targets(item, enrollment.group_id):
                cells.append(None)
                continue
            total += 1
            if item.kind == CourseItemKind.ACTIVITY:
                cell = activity_cell(item, progress.get((enrollment.user_id, item.activity_id)))
                done += int(cell["status"] == ProgressStatus.COMPLETED)
            else:
                cell = assessment_cell(
                    item, attempts.get((enrollment.user_id, item.assessment_id), []), teacher=True
                )
                done += int(cell["best_score"] is not None)
            cells.append(cell)
        user = enrollment.user
        rows.append(
            {
                "user": {
                    "id": str(user.pk),
                    "first_name": user.first_name,
                    "last_name": user.last_name,
                    "email": user.email,
                },
                "group": (
                    {"id": str(enrollment.group_id), "name": enrollment.group.name}
                    if enrollment.group_id
                    else None
                ),
                "cells": cells,
                "done": done,
                "total": total,
            }
        )
    return {"items": [item_summary(item) for item in items], "students": rows}


def student_progress(enrollment: Enrollment) -> dict[str, Any]:
    """Lo que el estudiante ve de sí mismo en el curso (sus elementos y su estado)."""
    items = [
        item for item in course_items(enrollment.course) if item_targets(item, enrollment.group_id)
    ]
    progress = _progress_by([enrollment.user_id], items)
    attempts = _attempts_by([enrollment.user_id], items)
    cells = {}
    for item in items:
        if item.kind == CourseItemKind.ACTIVITY:
            cells[str(item.pk)] = activity_cell(
                item, progress.get((enrollment.user_id, item.activity_id))
            )
        else:
            cells[str(item.pk)] = assessment_cell(
                item, attempts.get((enrollment.user_id, item.assessment_id), []), teacher=False
            )
    return cells


# --- Exportación CSV -------------------------------------------------------------------------


def _cell_text(cell: dict[str, Any] | None, kind: str) -> str:
    if cell is None:
        return "—"
    if kind == CourseItemKind.ACTIVITY:
        if cell["status"] == ProgressStatus.COMPLETED:
            return _("Completed (late)") if cell.get("late") else _("Completed")
        if cell["status"] == ProgressStatus.IN_PROGRESS:
            steps = cell.get("step_count")
            position = (cell.get("position") or 0) + 1
            return _("In progress (%(position)s/%(total)s)") % {
                "position": position,
                "total": steps or "?",
            }
        return _("Not started")
    if cell["best_score"] is None:
        return _("In progress") if cell["in_progress_attempt"] else _("Not taken")
    return f"{cell['best_score']:g} %"


def gradebook_csv(course: Course, group_id: Any = None, language: str = "es") -> str:
    with translation.override(language):
        return _gradebook_csv(course, group_id, language)


def _gradebook_csv(course: Course, group_id: Any, language: str) -> str:
    data = gradebook(course, group_id)
    buffer = io.StringIO()
    writer = csv.writer(buffer)
    titles = [
        (item["title"] or {}).get(language) or (item["title"] or {}).get("es") or _("Unavailable")
        for item in data["items"]
    ]
    writer.writerow([_("Last name"), _("First name"), _("Email"), _("Group"), *titles, _("Done")])
    for row in data["students"]:
        writer.writerow(
            [
                row["user"]["last_name"],
                row["user"]["first_name"],
                row["user"]["email"],
                row["group"]["name"] if row["group"] else "",
                *[
                    _cell_text(cell, item["kind"])
                    for cell, item in zip(row["cells"], data["items"], strict=True)
                ],
                f"{row['done']}/{row['total']}",
            ]
        )
    return buffer.getvalue()


# --- Estadísticas del curso ------------------------------------------------------------------


def _names(model: Any) -> dict[str, dict[str, str]]:
    return {
        code: {"es": name_es, "en": name_en or name_es}
        for code, name_es, name_en in model.objects.order_by("display_order", "code").values_list(
            "code", "name_es", "name_en"
        )
    }


def _counts(rows: list[tuple[list[str], bool]], names: dict[str, dict[str, str]]) -> list[dict]:
    totals: dict[str, list[int]] = {}
    for codes, correct in rows:
        for code in codes:
            entry = totals.setdefault(code, [0, 0])
            entry[0] += 1
            entry[1] += int(bool(correct))
    ordered = [code for code in names if code in totals] + sorted(
        code for code in totals if code not in names
    )
    return [
        {
            "key": code,
            "name": names.get(code, {"es": code, "en": code}),
            "answered": totals[code][0],
            "correct": totals[code][1],
        }
        for code in ordered
    ]


def course_statistics(course: Course, group_id: Any = None) -> dict[str, Any]:
    data = gradebook(course, group_id)
    items = course_items(course)
    per_item = []
    for index, item in enumerate(items):
        cells = [row["cells"][index] for row in data["students"] if row["cells"][index] is not None]
        entry = {**item_summary(item), "students": len(cells)}
        if item.kind == CourseItemKind.ACTIVITY:
            entry["started"] = sum(1 for cell in cells if cell["status"] != NOT_STARTED)
            entry["completed"] = sum(
                1 for cell in cells if cell["status"] == ProgressStatus.COMPLETED
            )
        else:
            scores = [cell["best_score"] for cell in cells if cell["best_score"] is not None]
            passed = [cell["passed"] for cell in cells if cell["passed"] is not None]
            entry["started"] = sum(1 for cell in cells if cell["attempts"])
            entry["completed"] = len(scores)
            entry["average_score"] = round(sum(scores) / len(scores), 1) if scores else None
            entry["pass_rate"] = round(100 * sum(passed) / len(passed), 1) if passed else None
        per_item.append(entry)

    user_ids = [row["user"]["id"] for row in data["students"]]
    assessment_ids = [item.assessment_id for item in items if item.assessment_id]
    answered = AttemptItem.objects.filter(
        attempt__assessment_id__in=assessment_ids,
        attempt__user_id__in=user_ids,
        answered_at__isnull=False,
    ).exclude(attempt__status=AttemptStatus.IN_PROGRESS)
    by_kind = Counter()
    correct_kind = Counter()
    systems: list[tuple[list[str], bool]] = []
    regions: list[tuple[list[str], bool]] = []
    errors = Counter()
    for kind, correct, system_codes, region_codes, subject_id in answered.values_list(
        "kind", "is_correct", "system_codes", "region_codes", "subject_id"
    ):
        by_kind[kind] += 1
        correct_kind[kind] += int(bool(correct))
        systems.append((system_codes or [], bool(correct)))
        regions.append((region_codes or [], bool(correct)))
        if not correct and subject_id:
            errors[subject_id] += 1
    published = PublishedStructure.objects.in_bulk(list(errors))
    frequent = []
    for structure_id, count in errors.most_common(FREQUENT_ERRORS):
        row = published.get(structure_id)
        frequent.append(
            {
                "structure": {
                    "id": str(structure_id),
                    "code": row.code if row else "",
                    "name": (
                        {"es": row.name_es, "en": row.name_en or row.name_es}
                        if row
                        else {"es": "", "en": ""}
                    ),
                },
                "errors": count,
            }
        )
    return {
        "students": len(data["students"]),
        "items": per_item,
        "by_kind": [
            {"kind": kind, "answered": by_kind[kind], "correct": correct_kind[kind]}
            for kind in QuestionKind.values
            if by_kind[kind]
        ],
        "by_system": _counts(systems, _names(AnatomicalSystem)),
        "by_region": _counts(regions, _names(AnatomicalRegion)),
        "frequent_errors": frequent,
    }


# --- Estadísticas institucionales (agregadas) -------------------------------------------------


def institution_statistics(institution: Institution) -> dict[str, Any]:
    roles = Counter(
        Membership.objects.filter(institution=institution).values_list("role", flat=True)
    )
    courses = list(Course.objects.filter(institution=institution))
    by_status = Counter(course.status for course in courses)
    student_ids = set(
        Enrollment.objects.filter(
            course__institution=institution,
            role=CourseRole.STUDENT,
            course__status=CourseStatus.ACTIVE,
        ).values_list("user_id", flat=True)
    )
    since = timezone.now() - timedelta(days=ACTIVE_DAYS)
    course_activities = CourseItem.objects.filter(
        module__course__institution=institution, kind=CourseItemKind.ACTIVITY
    ).values_list("activity_id", flat=True)
    course_assessments = CourseItem.objects.filter(
        module__course__institution=institution, kind=CourseItemKind.ASSESSMENT
    ).values_list("assessment_id", flat=True)
    # Activos: con actividad reciente en el contenido de los cursos (no en su uso privado).
    active = set(
        LearningProgress.objects.filter(
            user_id__in=student_ids,
            item_id__in=list(course_activities),
            last_activity_at__gte=since,
        ).values_list("user_id", flat=True)
    ) | set(
        Attempt.objects.filter(
            user_id__in=student_ids,
            assessment_id__in=list(course_assessments),
            started_at__gte=since,
        ).values_list("user_id", flat=True)
    )
    per_course = []
    for course in sorted(courses, key=lambda c: (c.status != CourseStatus.ACTIVE, c.title)):
        data = gradebook(course)
        total = sum(row["total"] for row in data["students"])
        done = sum(row["done"] for row in data["students"])
        scores = [
            cell["best_score"]
            for row in data["students"]
            for cell in row["cells"]
            if cell is not None and "best_score" in cell and cell["best_score"] is not None
        ]
        per_course.append(
            {
                "id": str(course.pk),
                "title": course.title,
                "status": course.status,
                "students": len(data["students"]),
                "teachers": Enrollment.objects.filter(
                    course=course, role=CourseRole.TEACHER
                ).count(),
                "completion": round(100 * done / total, 1) if total else None,
                "average_score": round(sum(scores) / len(scores), 1) if scores else None,
            }
        )
    return {
        "members": {role: roles.get(role, 0) for role in InstitutionRole.values},
        "courses": {status: by_status.get(status, 0) for status in CourseStatus.values},
        "students_enrolled": len(student_ids),
        "students_active": len(active),
        "active_days": ACTIVE_DAYS,
        "per_course": per_course,
    }


def course_counts(courses: list[Course]) -> dict[Any, dict[str, int]]:
    """Número de estudiantes y de elementos de cada curso (listas)."""
    rows = Course.objects.filter(pk__in=[course.pk for course in courses]).annotate(
        student_count=Count("enrollments", filter=Q(enrollments__role=CourseRole.STUDENT)),
        teacher_count=Count("enrollments", filter=Q(enrollments__role=CourseRole.TEACHER)),
    )
    item_counts = dict(
        CourseItem.objects.filter(module__course__in=courses)
        .values_list("module__course_id")
        .annotate(total=Count("id"))
        .values_list("module__course_id", "total")
    )
    return {
        row.pk: {
            "students": row.student_count,
            "teachers": row.teacher_count,
            "items": item_counts.get(row.pk, 0),
        }
        for row in rows
    }


def institution_report_csv(institution: Institution, language: str = "es") -> str:
    """Informe de la institución: cifras agregadas por curso, sin datos individuales (ADR 0050)."""
    with translation.override(language):
        data = institution_statistics(institution)
        buffer = io.StringIO()
        writer = csv.writer(buffer)
        writer.writerow(
            [
                _("Course"),
                _("Status"),
                _("Students"),
                _("Teachers"),
                _("Completed (%)"),
                _("Average score (%)"),
            ]
        )
        for row in data["per_course"]:
            writer.writerow(
                [
                    row["title"],
                    CourseStatus(row["status"]).label,
                    row["students"],
                    row["teachers"],
                    "" if row["completion"] is None else row["completion"],
                    "" if row["average_score"] is None else row["average_score"],
                ]
            )
        return buffer.getvalue()
