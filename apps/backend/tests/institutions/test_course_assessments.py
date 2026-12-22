"""Evaluaciones del curso: ventana, intentos, grupos y resultados al cerrar (ADR 0046)."""

from datetime import timedelta

import pytest
from django.utils import timezone

from apps.assessments import services as assessment_services
from apps.assessments.models import Attempt, AttemptItem
from apps.institutions import courses as services
from apps.institutions.models import CourseGroup, Enrollment
from apps.progress.models import StructureMastery
from tests.assessments.factories import make_lab
from tests.institutions.factories import client_for, make_campus, make_course, make_module

pytestmark = pytest.mark.django_db

ATTEMPTS = "/api/v1/assessments/attempts/"


@pytest.fixture
def campus():
    return make_campus()


@pytest.fixture
def course(campus):
    return make_course(campus)


@pytest.fixture
def lab(editor, reviewer):
    return make_lab(editor, reviewer)


@pytest.fixture
def enrolled(campus, course):
    client_for(campus.student).post("/api/v1/courses/join/", {"code": course.join_code})
    return campus.student


def make_item(campus, course, lab=None, *, config=None, **data):
    module = make_module(course, campus.teacher)
    base = {"title": "[FICTICIO] Parcial", "kinds": ["SYSTEM"], "question_count": 3}
    return services.add_assessment_item(campus.teacher, module, {**base, **(config or {})}, data)


def start(user, course, item):
    return client_for(user).post(f"/api/v1/courses/{course.pk}/items/{item.pk}/attempts/")


def right(attempt_id, position):
    item = AttemptItem.objects.get(attempt_id=attempt_id, position=position)
    return {"option": item.answer_key["options"][0]}


def test_only_enrolled_students_start_course_assessments(campus, course, lab, enrolled) -> None:
    item = make_item(campus, course)
    assert start(campus.outsider, course, item).status_code == 404
    assert start(campus.teacher, course, item).json()["code"] == "not_enrolled"
    response = start(enrolled, course, item)
    assert response.status_code == 201, response.json()
    assert response.json()["assessment"]["slug"] == item.assessment.slug
    # El intento enlaza con su curso; también en el historial de intentos.
    course_ref = {"id": str(course.pk), "title": course.title}
    assert response.json()["assessment"]["course"] == course_ref
    history = client_for(enrolled).get(ATTEMPTS).json()["results"]
    assert history[0]["assessment"]["course"] == course_ref
    # El laboratorio público no la empieza.
    generic = client_for(enrolled).post(ATTEMPTS, {"assessment": item.assessment.slug})
    assert generic.status_code == 404


def test_an_open_attempt_is_resumed_instead_of_creating_another(campus, course, lab, enrolled):
    item = make_item(campus, course, max_attempts=1)
    first = start(enrolled, course, item).json()
    again = start(enrolled, course, item).json()
    assert again["id"] == first["id"]
    client_for(enrolled).post(f"{ATTEMPTS}{first['id']}/finish/")
    response = start(enrolled, course, item)
    assert response.status_code == 409
    assert response.json()["code"] == "no_attempts_left"


def test_the_window_is_enforced(campus, course, lab, enrolled) -> None:
    now = timezone.now()
    future = make_item(campus, course, available_from=now + timedelta(hours=1))
    assert start(enrolled, course, future).json()["code"] == "not_open_yet"
    past = make_item(
        campus, course, available_from=now - timedelta(days=2), due_at=now - timedelta(days=1)
    )
    assert start(enrolled, course, past).json()["code"] == "closed"


def test_the_deadline_never_passes_the_due_date(campus, course, lab, enrolled) -> None:
    due = timezone.now() + timedelta(minutes=10)
    item = make_item(campus, course, config={"time_limit_minutes": 60}, due_at=due)
    attempt = Attempt.objects.get(pk=start(enrolled, course, item).json()["id"])
    assert attempt.deadline == due


def test_items_for_other_groups_cannot_be_started(campus, course, lab, enrolled) -> None:
    group_a = services.create_group(campus.teacher, course, "Grupo A")
    group_b = services.create_group(campus.teacher, course, "Grupo B")
    Enrollment.objects.filter(course=course, user=enrolled).update(group=group_a)
    item = make_item(campus, course, groups=[group_b])
    response = start(enrolled, course, item)
    assert response.status_code == 403
    assert response.json()["code"] == "not_for_your_group"
    detail = client_for(enrolled).get(f"/api/v1/courses/{course.pk}/").json()
    assert all(not module["items"] for module in detail["modules"])
    assert CourseGroup.objects.count() == 2


def test_inactive_courses_cannot_be_taken(campus, course, lab, enrolled) -> None:
    item = make_item(campus, course)
    course.status = "ARCHIVED"
    course.save()
    assert start(enrolled, course, item).json()["code"] == "course_not_active"


def test_results_after_close_stay_hidden_until_the_due_date(campus, course, lab, enrolled):
    due = timezone.now() + timedelta(hours=1)
    item = make_item(
        campus,
        course,
        config={"mode": "EXAM", "passing_percent": 50},
        due_at=due,
        results_visibility="AFTER_CLOSE",
    )
    attempt_id = start(enrolled, course, item).json()["id"]
    client = client_for(enrolled)
    for position in range(3):
        client.put(
            f"{ATTEMPTS}{attempt_id}/items/{position}/answer/",
            right(attempt_id, position),
            format="json",
        )
    finished = client.post(f"{ATTEMPTS}{attempt_id}/finish/").json()
    assert finished["status"] == "FINISHED"
    assert finished["score_percent"] is None
    assert finished["correct_count"] is None
    assert finished["passed"] is None
    assert finished["results_available_at"] is not None
    detail = client.get(f"{ATTEMPTS}{attempt_id}/").json()
    assert all(question["feedback"] is None for question in detail["items"])
    # Ni el progreso del curso ni las estadísticas personales la delatan.
    progress = client.get(f"/api/v1/courses/{course.pk}/progress/").json()
    cell = next(row for row in progress if row["item"] == str(item.pk))
    assert cell["best_score"] is None
    assert cell["results_hidden"] is True
    assert client.get("/api/v1/assessments/statistics/").json()["answered"] == 0
    attempt = Attempt.objects.get(pk=attempt_id)
    assert attempt.mastery_pending is True
    assert not StructureMastery.objects.filter(user=enrolled, times_assessed__gt=0).exists()
    # El docente sí ve la puntuación.
    gradebook = client_for(campus.teacher).get(f"/api/v1/courses/{course.pk}/gradebook/").json()
    teacher_cell = gradebook["students"][0]["cells"][0]
    assert teacher_cell["best_score"] == 100.0
    assert teacher_cell["passed"] is True

    # Al llegar la fecha límite se ven los resultados y se registra el dominio.
    Attempt.objects.filter(pk=attempt_id).update(results_available_at=timezone.now())
    item.due_at = timezone.now()
    item.save(update_fields=["due_at"])
    assert assessment_services.release_results() == 1
    assert assessment_services.release_results() == 0
    detail = client.get(f"{ATTEMPTS}{attempt_id}/").json()
    assert detail["score_percent"] == 100.0
    assert all(question["feedback"] is not None for question in detail["items"])
    assert StructureMastery.objects.filter(user=enrolled, times_assessed__gt=0).exists()
    progress = client.get(f"/api/v1/courses/{course.pk}/progress/").json()
    assert progress[0]["best_score"] == 100.0
    assert client.get("/api/v1/assessments/statistics/").json()["answered"] == 3


def test_editing_a_taken_assessment_only_allows_harmless_changes(campus, course, lab, enrolled):
    item = make_item(campus, course)
    start(enrolled, course, item)
    teacher = client_for(campus.teacher)
    url = f"/api/v1/courses/{course.pk}/items/{item.pk}/"
    response = teacher.patch(url, {"assessment": {"question_count": 5}}, format="json")
    assert response.status_code == 409
    assert response.json()["code"] == "has_attempts"
    response = teacher.patch(url, {"assessment": {"title": "[FICTICIO] Parcial 1"}}, format="json")
    assert response.status_code == 200
    assert response.json()["assessment"]["title"]["es"] == "[FICTICIO] Parcial 1"
