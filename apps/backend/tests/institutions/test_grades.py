"""Calificaciones, exportación, estadísticas y privacidad (ADR 0046 y 0047). Todo es FICTICIO."""

import pytest

from apps.institutions import courses as services
from apps.institutions.models import Enrollment
from tests.anatomy.factories import publish
from tests.assessments.factories import make_lab
from tests.institutions.factories import (
    client_for,
    make_campus,
    make_course,
    make_module,
    make_user,
)
from tests.learning.factories import make_lesson, make_tour, make_world

pytestmark = pytest.mark.django_db

ATTEMPTS = "/api/v1/assessments/attempts/"


@pytest.fixture
def campus():
    return make_campus()


@pytest.fixture
def setup(campus, editor, reviewer):
    """Curso activo con un recorrido, una lección para el grupo B y un examen."""
    course = make_course(campus)
    world = make_world(editor, reviewer)
    publish(make_tour(world, slug="recorrido-ficticio"), editor, reviewer)
    publish(make_lesson(world, slug="leccion-ficticia"), editor, reviewer)
    make_lab(editor, reviewer)
    module = make_module(course, campus.teacher)
    group_a = services.create_group(campus.teacher, course, "Grupo A")
    group_b = services.create_group(campus.teacher, course, "Grupo B")
    tour = services.add_activity_item(campus.teacher, module, "TOUR", "recorrido-ficticio", {})
    lesson = services.add_activity_item(
        campus.teacher, module, "LESSON", "leccion-ficticia", {"groups": [group_b]}
    )
    exam = services.add_assessment_item(
        campus.teacher,
        module,
        {
            "title": "[FICTICIO] Parcial",
            "kinds": ["SYSTEM"],
            "question_count": 3,
            "mode": "EXAM",
            "passing_percent": 60,
        },
        {},
    )
    alba = campus.student
    bruno = make_user("bruno.ficticio@example.com", first_name="Bruno")
    for user, group in ((alba, group_a), (bruno, group_b)):
        services.join_course(user, course.join_code)
        Enrollment.objects.filter(course=course, user=user).update(group=group)
    return {
        "course": course,
        "tour": tour,
        "lesson": lesson,
        "exam": exam,
        "alba": alba,
        "bruno": bruno,
        "group_a": group_a,
        "group_b": group_b,
    }


def take_exam(user, course, item, correct: int):
    client = client_for(user)
    attempt = client.post(f"/api/v1/courses/{course.pk}/items/{item.pk}/attempts/").json()
    from apps.assessments.models import AttemptItem

    for position in range(3):
        question = AttemptItem.objects.get(attempt_id=attempt["id"], position=position)
        options = question.answer_key["options"]
        chosen = (
            options[0]
            if position < correct
            else next(o["id"] for o in question.options if o["id"] not in options)
        )
        client.put(
            f"{ATTEMPTS}{attempt['id']}/items/{position}/answer/", {"option": chosen}, format="json"
        )
    client.post(f"{ATTEMPTS}{attempt['id']}/finish/")
    return attempt["id"]


def test_the_gradebook_shows_the_course_work_of_each_student(campus, setup) -> None:
    course = setup["course"]
    alba = client_for(setup["alba"])
    alba.put(
        "/api/v1/progress/activities/tours/recorrido-ficticio/", {"position": 1}, format="json"
    )
    alba.post("/api/v1/progress/activities/tours/recorrido-ficticio/complete/")
    take_exam(setup["alba"], course, setup["exam"], correct=2)
    take_exam(setup["alba"], course, setup["exam"], correct=3)
    data = client_for(campus.teacher).get(f"/api/v1/courses/{course.pk}/gradebook/").json()
    assert [item["kind"] for item in data["items"]] == ["ACTIVITY", "ACTIVITY", "ASSESSMENT"]
    rows = {row["user"]["first_name"]: row for row in data["students"]}
    alba_row = rows["Alba"]
    assert alba_row["group"]["name"] == "Grupo A"
    assert alba_row["cells"][0]["status"] == "COMPLETED"
    assert alba_row["cells"][1] is None  # la lección es del grupo B
    assert alba_row["cells"][2]["attempts"] == 2
    assert alba_row["cells"][2]["best_score"] == 100.0
    assert alba_row["cells"][2]["passed"] is True
    assert (alba_row["done"], alba_row["total"]) == (2, 2)
    bruno_row = rows["Bruno"]
    assert bruno_row["cells"][1]["status"] == "NOT_STARTED"
    assert (bruno_row["done"], bruno_row["total"]) == (0, 3)
    filtered = client_for(campus.teacher).get(
        f"/api/v1/courses/{course.pk}/gradebook/", {"group": str(setup["group_b"].pk)}
    )
    assert [row["user"]["first_name"] for row in filtered.json()["students"]] == ["Bruno"]


def test_the_gradebook_is_only_for_the_teachers(campus, setup) -> None:
    url = f"/api/v1/courses/{setup['course'].pk}/gradebook/"
    assert client_for(setup["alba"]).get(url).status_code == 403
    # La administración institucional ve agregados, no resultados individuales (ADR 0047).
    assert client_for(campus.admin).get(url).status_code == 403
    assert client_for(campus.outsider).get(url).status_code == 404


def test_private_practice_is_not_visible_to_the_teacher(campus, setup) -> None:
    client_for(setup["alba"]).post(
        ATTEMPTS,
        {"practice": {"kinds": ["SYSTEM"], "question_count": 2, "fictitious": True}},
        format="json",
    )
    data = client_for(campus.teacher).get(f"/api/v1/courses/{setup['course'].pk}/statistics/")
    assert data.json()["by_kind"] == []
    gradebook = client_for(campus.teacher).get(f"/api/v1/courses/{setup['course'].pk}/gradebook/")
    alba_row = next(
        row for row in gradebook.json()["students"] if row["user"]["first_name"] == "Alba"
    )
    assert alba_row["cells"][2]["attempts"] == 0


def test_grades_are_exported_in_csv(campus, setup) -> None:
    take_exam(setup["alba"], setup["course"], setup["exam"], correct=2)
    response = client_for(campus.teacher).get(f"/api/v1/courses/{setup['course'].pk}/gradebook.csv")
    assert response.status_code == 200
    assert response["Content-Type"].startswith("text/csv")
    assert "attachment" in response["Content-Disposition"]
    text = response.content.decode("utf-8-sig")
    header, *rows = text.strip().splitlines()
    assert header.startswith("Apellidos,Nombre,Correo,Grupo")
    assert "[FICTICIO] Parcial" in header
    alba = next(row for row in rows if "alumna.ficticia@example.com" in row)
    assert "66.7 %" in alba
    assert "—" in alba  # la lección no va dirigida a su grupo
    assert (
        client_for(setup["alba"])
        .get(f"/api/v1/courses/{setup['course'].pk}/gradebook.csv")
        .status_code
        == 403
    )


def test_course_statistics_aggregate_items_and_answers(campus, setup) -> None:
    take_exam(setup["alba"], setup["course"], setup["exam"], correct=3)
    take_exam(setup["bruno"], setup["course"], setup["exam"], correct=1)
    data = (
        client_for(campus.teacher).get(f"/api/v1/courses/{setup['course'].pk}/statistics/").json()
    )
    assert data["students"] == 2
    exam = next(item for item in data["items"] if item["kind"] == "ASSESSMENT")
    assert exam["completed"] == 2
    assert exam["average_score"] == pytest.approx((100.0 + 33.3) / 2, abs=0.1)
    assert exam["pass_rate"] == 50.0
    assert data["by_kind"] == [{"kind": "SYSTEM", "answered": 6, "correct": 4}]
    assert sum(row["errors"] for row in data["frequent_errors"]) == 2
    assert all(row["structure"]["name"]["es"] for row in data["frequent_errors"])


def test_students_see_their_own_progress_in_the_course(campus, setup) -> None:
    take_exam(setup["alba"], setup["course"], setup["exam"], correct=3)
    progress = (
        client_for(setup["alba"]).get(f"/api/v1/courses/{setup['course'].pk}/progress/").json()
    )
    by_item = {row["item"]: row for row in progress}
    assert str(setup["lesson"].pk) not in by_item  # es del otro grupo
    assert by_item[str(setup["exam"].pk)]["best_score"] == 100.0
    assert by_item[str(setup["tour"].pk)]["status"] == "NOT_STARTED"


def test_institution_statistics_count_active_students_from_course_work(campus, setup) -> None:
    take_exam(setup["alba"], setup["course"], setup["exam"], correct=3)
    data = (
        client_for(campus.admin)
        .get(f"/api/v1/institutions/{campus.institution.pk}/statistics/")
        .json()
    )
    assert data["members"]["STUDENT"] == 2
    assert data["students_enrolled"] == 2
    assert data["students_active"] == 1
    row = data["per_course"][0]
    assert row["students"] == 2
    assert row["average_score"] == 100.0
    assert row["completion"] == pytest.approx(100 * 1 / 5, abs=0.1)
