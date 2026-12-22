"""API del laboratorio de evaluación: intentos, corrección, tiempos, privacidad y estadísticas.

Todo el contenido es FICTICIO (tests/assessments/factories.py).
"""

from datetime import timedelta

import pytest
from django.test import override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from apps.accounts.services import register_user
from apps.assessments.models import Assessment, Attempt, AttemptItem
from apps.progress.models import MasteryLevel, StructureMastery
from tests.assessments.factories import make_lab
from tests.conftest import TEST_PASSWORD, login
from tests.subscriptions.factories import grant_plus

pytestmark = pytest.mark.django_db
BASE = "/api/v1/assessments"
ATTEMPTS = f"{BASE}/attempts/"


@pytest.fixture
def lab(editor, reviewer):
    return make_lab(editor, reviewer)


def authenticated(api_client: APIClient, email: str) -> APIClient:
    access = login(api_client, email).json()["access"]
    client = APIClient()
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")
    return client


@pytest.fixture
def client(api_client, student) -> APIClient:
    return authenticated(api_client, student.email)


def practice(client: APIClient, **settings):
    body = {"kinds": ["SYSTEM"], "question_count": 3, "fictitious": True, **settings}
    return client.post(ATTEMPTS, {"practice": body}, format="json")


def key(attempt_id: str, position: int) -> dict:
    return AttemptItem.objects.get(attempt_id=attempt_id, position=position).answer_key


def right_answer(attempt_id: str, position: int) -> dict:
    item = AttemptItem.objects.get(attempt_id=attempt_id, position=position)
    if item.kind == "IDENTIFY_3D":
        return {"structure_id": item.answer_key["structure_ids"][0]}
    if item.kind == "SPOTTER":
        return {"text": item.feedback["accepted_names"]["es"][0]}
    return {"option": item.answer_key["options"][0]}


def wrong_option(attempt_id: str, position: int) -> dict:
    item = AttemptItem.objects.get(attempt_id=attempt_id, position=position)
    chosen = next(o["id"] for o in item.options if o["id"] not in item.answer_key["options"])
    return {"option": chosen}


def answer(client: APIClient, attempt_id: str, position: int, body: dict):
    return client.put(f"{ATTEMPTS}{attempt_id}/items/{position}/answer/", body, format="json")


def make_assessment(lab, **fields) -> Assessment:
    data = {
        "slug": "evaluacion-ficticia",
        "title_es": "[FICTICIO] Evaluación de prueba",
        "kinds": ["SYSTEM", "IDENTIFY_3D"],
        "asset": lab.model,
        "question_count": 4,
        "is_published": True,
        "published_at": timezone.now(),
        "is_fictitious": True,
    }
    data.update(fields)
    return Assessment.objects.create(**data)


# --- Evaluaciones publicadas ------------------------------------------------------------------


def test_published_assessments_are_public(lab, bare_client) -> None:
    make_assessment(lab, mode="EXAM", time_limit_minutes=20, passing_percent=60)
    make_assessment(lab, slug="borrador-ficticio", is_published=False)

    listed = bare_client.get(f"{BASE}/").json()["results"]
    detail = bare_client.get(f"{BASE}/evaluacion-ficticia/").json()

    assert [item["slug"] for item in listed] == ["evaluacion-ficticia"]
    assert detail["mode"] == "EXAM"
    assert detail["asset"]["title"] == "[FICTICIO] Modelo del laboratorio"
    title = "[FICTICIO] Evaluación de prueba"
    assert detail["title"] == {"es": title, "en": title}  # sin título en inglés: el español
    assert bare_client.get(f"{BASE}/borrador-ficticio/").status_code == 404
    with override_settings(ANATOMY_ALLOW_FICTITIOUS_CONTENT=False):
        assert bare_client.get(f"{BASE}/").json()["results"] == []


def test_attempts_and_statistics_require_a_session(lab, bare_client) -> None:
    assert bare_client.get(ATTEMPTS).status_code == 401
    assert bare_client.post(ATTEMPTS, {"practice": {"kinds": ["SYSTEM"]}}).status_code == 401
    assert bare_client.get(f"{BASE}/statistics/").status_code == 401


# --- Empezar --------------------------------------------------------------------------------


def test_practice_settings_are_validated(client, lab) -> None:
    def errors(body):
        response = client.post(ATTEMPTS, body, format="json")
        assert response.status_code == 400
        return response.json()["errors"]

    assert "non_field_errors" in errors({})
    assert "non_field_errors" in errors(
        {"assessment": "x", "practice": {"kinds": ["SYSTEM"], "fictitious": True}}
    )
    assert "kinds" in errors({"practice": {"kinds": [], "fictitious": True}})["practice"]
    assert errors({"practice": {"kinds": ["SYSTEM", "SYSTEM"], "fictitious": True}})["practice"][
        "kinds"
    ] == ["Cada tipo de pregunta solo puede elegirse una vez."]
    unknown = errors({"practice": {"kinds": ["SYSTEM"], "system_codes": ["inventado"]}})
    assert unknown["practice"]["system_codes"] == ["Sistemas desconocidos: inventado."]
    assert errors({"practice": {"kinds": ["SPOTTER"], "fictitious": True}})["practice"][
        "asset"
    ] == ["Las preguntas 3D necesitan un modelo 3D aprobado."]
    lab.model.status = "PROPOSED"
    lab.model.save()
    assert (
        "asset"
        in errors({"practice": {"kinds": ["SPOTTER"], "asset": str(lab.model.pk)}})["practice"]
    )
    with override_settings(ANATOMY_ALLOW_FICTITIOUS_CONTENT=False):
        assert (
            "fictitious"
            in errors({"practice": {"kinds": ["SYSTEM"], "fictitious": True}})["practice"]
        )


def test_starting_a_practice_freezes_questions_without_their_answers(client, lab, student) -> None:
    response = practice(client, kinds=["SYSTEM", "REGION", "SPOTTER"], asset=str(lab.model.pk))

    assert response.status_code == 201
    body = response.json()
    assert body["status"] == "IN_PROGRESS"
    assert body["mode"] == "PRACTICE"
    assert body["question_count"] == 3
    assert body["asset"]["id"] == str(lab.model.pk)
    assert body["is_fictitious"] is True
    assert body["settings"]["kinds"] == ["SYSTEM", "REGION", "SPOTTER"]
    kinds = [item["kind"] for item in body["items"]]
    assert sorted(kinds) == ["REGION", "SPOTTER", "SYSTEM"]
    for item in body["items"]:
        assert item["feedback"] is None
        assert item["answer"] is None
        assert "answer_key" not in item
        assert item["academic_status"] == "NOT_APPLICABLE"
    spotter = next(item for item in body["items"] if item["kind"] == "SPOTTER")
    assert spotter["options"] == []
    assert len(spotter["highlight"]) == 1
    assert Attempt.objects.get(pk=body["id"]).user == student


def test_without_enough_content_the_attempt_is_not_created(client, lab) -> None:
    response = practice(client, region_codes=["perineum"])

    assert response.status_code == 400
    assert response.json()["code"] == "not_enough_content"
    assert not Attempt.objects.exists()


def test_an_assessment_is_started_with_its_own_settings(client, lab) -> None:
    make_assessment(lab, mode="EXAM", time_limit_minutes=15, passing_percent=75)

    body = client.post(ATTEMPTS, {"assessment": "evaluacion-ficticia"}, format="json").json()

    assert body["assessment"]["slug"] == "evaluacion-ficticia"
    assert body["assessment"]["course"] is None  # evaluación pública, sin curso
    assert body["mode"] == "EXAM"
    assert body["passing_percent"] == 75
    assert body["correct_count"] is None  # examen en curso
    started = timezone.datetime.fromisoformat(body["started_at"])
    deadline = timezone.datetime.fromisoformat(body["deadline"])
    assert deadline - started == timedelta(minutes=15)
    missing = client.post(ATTEMPTS, {"assessment": "no-existe"}, format="json")
    assert missing.status_code == 404


# --- Práctica -------------------------------------------------------------------------------


def test_practice_gives_feedback_after_each_final_answer(client, lab) -> None:
    attempt = practice(client).json()["id"]

    right = answer(client, attempt, 0, right_answer(attempt, 0))
    again = answer(client, attempt, 0, right_answer(attempt, 0))
    wrong = answer(client, attempt, 1, wrong_option(attempt, 1))
    invalid = answer(client, attempt, 2, {"option": "z"})

    assert right.status_code == 200
    feedback = right.json()["feedback"]
    assert feedback["is_correct"] is True
    assert feedback["correct_options"] == key(attempt, 0)["options"]
    assert feedback["explanation"]["es"].startswith("Según su ficha publicada")
    assert feedback["sources"][0]["title"].startswith("[FICTICIO]")
    assert feedback["structures"][0]["code"].startswith("AL-")
    assert again.status_code == 409
    assert again.json()["code"] == "already_answered"
    assert wrong.json()["feedback"]["is_correct"] is False
    assert invalid.status_code == 400
    assert invalid.json()["errors"]["option"] == ["Elige una de las opciones."]
    state = client.get(f"{ATTEMPTS}{attempt}/").json()
    assert state["answered_count"] == 2
    assert state["correct_count"] == 1
    assert state["items"][2]["feedback"] is None


def test_identification_and_spotter_are_graded_on_the_server(client, lab) -> None:
    attempt = practice(
        client, kinds=["IDENTIFY_3D", "SPOTTER"], asset=str(lab.model.pk), question_count=4
    ).json()
    items = {item["position"]: item for item in attempt["items"]}
    identify = next(pos for pos, item in items.items() if item["kind"] == "IDENTIFY_3D")
    spotter = next(pos for pos, item in items.items() if item["kind"] == "SPOTTER")
    others = [pos for pos in items if pos not in (identify, spotter)]

    clicked = answer(client, attempt["id"], identify, right_answer(attempt["id"], identify))
    named = answer(
        client,
        attempt["id"],
        spotter,
        {"text": "  " + right_answer(attempt["id"], spotter)["text"].upper() + " izquierda "},
    )
    elsewhere = answer(client, attempt["id"], others[0], {"structure_id": lab.id("nerve_head")})
    nonsense = answer(client, attempt["id"], others[1], {"structure_id": "no-es-un-uuid"})

    assert clicked.json()["feedback"]["is_correct"] is True
    assert clicked.json()["answer"] == right_answer(attempt["id"], identify)
    assert named.json()["feedback"]["is_correct"] is True
    assert named.json()["feedback"]["accepted_names"]["en"]
    assert elsewhere.json()["feedback"]["is_correct"] is False
    assert nonsense.status_code == 400


# --- Examen ----------------------------------------------------------------------------------


def test_exam_feedback_waits_until_the_end_and_answers_can_change(client, lab) -> None:
    make_assessment(lab, mode="EXAM", kinds=["SYSTEM"], question_count=2, passing_percent=50)
    attempt = client.post(ATTEMPTS, {"assessment": "evaluacion-ficticia"}, format="json").json()
    attempt_id = attempt["id"]

    first = answer(client, attempt_id, 0, wrong_option(attempt_id, 0))
    changed = answer(client, attempt_id, 0, right_answer(attempt_id, 0))
    in_progress = client.get(f"{ATTEMPTS}{attempt_id}/").json()
    finished = client.post(f"{ATTEMPTS}{attempt_id}/finish/").json()
    again = client.post(f"{ATTEMPTS}{attempt_id}/finish/").json()
    late = answer(client, attempt_id, 1, right_answer(attempt_id, 1))

    assert first.json()["feedback"] is None
    assert changed.json()["feedback"] is None
    assert in_progress["correct_count"] is None
    assert in_progress["answered_count"] == 1
    assert finished["status"] == "FINISHED"
    assert finished["correct_count"] == 1
    assert finished["score_percent"] == 50.0
    assert finished["passed"] is True
    assert finished["items"][0]["feedback"]["is_correct"] is True
    assert finished["items"][1]["feedback"]["is_correct"] is None  # sin contestar
    assert again["finished_at"] == finished["finished_at"]
    assert late.status_code == 409
    assert late.json()["code"] == "attempt_closed"


def test_the_server_closes_an_exam_when_its_time_is_up(client, lab) -> None:
    make_assessment(lab, mode="EXAM", kinds=["SYSTEM"], question_count=2, time_limit_minutes=5)
    attempt_id = client.post(ATTEMPTS, {"assessment": "evaluacion-ficticia"}, format="json").json()[
        "id"
    ]
    answer(client, attempt_id, 0, right_answer(attempt_id, 0))
    Attempt.objects.filter(pk=attempt_id).update(deadline=timezone.now() - timedelta(seconds=6))

    expired = client.get(f"{ATTEMPTS}{attempt_id}/").json()
    late = answer(client, attempt_id, 1, right_answer(attempt_id, 1))

    assert expired["status"] == "EXPIRED"
    assert expired["correct_count"] == 1
    assert expired["score_percent"] == 50.0
    assert expired["passed"] is None  # sin umbral de aprobado
    assert late.status_code == 409


def test_spotter_stations_have_their_own_time(client, lab) -> None:
    make_assessment(lab, mode="EXAM", kinds=["SPOTTER"], question_count=2, station_seconds=30)
    attempt_id = client.post(ATTEMPTS, {"assessment": "evaluacion-ficticia"}, format="json").json()[
        "id"
    ]

    opened = client.post(f"{ATTEMPTS}{attempt_id}/items/0/open/")
    reopened = client.post(f"{ATTEMPTS}{attempt_id}/items/0/open/")
    in_time = answer(client, attempt_id, 0, right_answer(attempt_id, 0))
    AttemptItem.objects.filter(attempt_id=attempt_id, position=0).update(
        opened_at=timezone.now() - timedelta(seconds=40)
    )
    too_late = answer(client, attempt_id, 0, {"text": "otra cosa"})

    assert opened.status_code == 200
    assert opened.json()["station_seconds"] == 30
    assert reopened.json()["opened_at"] == opened.json()["opened_at"]
    assert in_time.status_code == 200
    assert too_late.status_code == 409
    assert too_late.json()["code"] == "station_closed"
    assert client.post(f"{ATTEMPTS}{attempt_id}/items/9/open/").status_code == 404


# --- Privacidad, dominio y estadísticas -----------------------------------------------------


def test_attempts_are_private(client, lab, api_client) -> None:
    attempt_id = practice(client).json()["id"]
    register_user(
        email="otra.estudiante.ficticia@example.com",
        password=TEST_PASSWORD,
        first_name="Otra",
        last_name="Prueba",
    )
    other = authenticated(
        APIClient(headers={"X-Requested-With": "XMLHttpRequest"}),
        "otra.estudiante.ficticia@example.com",
    )

    assert other.get(f"{ATTEMPTS}{attempt_id}/").status_code == 404
    assert answer(other, attempt_id, 0, {"option": "a"}).status_code == 404
    assert other.post(f"{ATTEMPTS}{attempt_id}/finish/").status_code == 404
    assert other.get(ATTEMPTS).json()["results"] == []
    assert client.get(ATTEMPTS).json()["results"][0]["id"] == attempt_id


def test_three_correct_answers_in_a_row_master_a_structure(client, lab, student) -> None:
    subject = None
    for _round in range(3):
        attempt = practice(client, question_count=1, system_codes=["skeletal"]).json()
        item = AttemptItem.objects.get(attempt_id=attempt["id"], position=0)
        # Siempre el mismo hueso: se fija la estructura preguntada.
        subject = subject or item.subject_id
        AttemptItem.objects.filter(pk=item.pk).update(subject_id=subject)
        answer(client, attempt["id"], 0, right_answer(attempt["id"], 0))
    mastery = StructureMastery.objects.get(user=student, structure_id=subject)
    assert mastery.level == MasteryLevel.MASTERED
    assert mastery.times_assessed == mastery.times_correct == mastery.correct_streak == 3
    assert mastery.mastered_at is not None

    attempt = practice(client, question_count=1, system_codes=["skeletal"]).json()
    AttemptItem.objects.filter(attempt_id=attempt["id"]).update(subject_id=subject)
    answer(client, attempt["id"], 0, wrong_option(attempt["id"], 0))

    mastery.refresh_from_db()
    assert mastery.level == MasteryLevel.SEEN
    assert mastery.correct_streak == 0
    assert mastery.times_assessed == 4
    dashboard = client.get("/api/v1/progress/dashboard/").json()
    assert dashboard["structures"] == {"seen": 1, "studied": 0, "mastered": 0}


def test_statistics_count_practice_and_finished_exams_only(client, lab, student) -> None:
    attempt_id = practice(client, kinds=["SYSTEM", "REGION"], question_count=2).json()["id"]
    answer(client, attempt_id, 0, right_answer(attempt_id, 0))
    answer(client, attempt_id, 1, wrong_option(attempt_id, 1))
    make_assessment(lab, mode="EXAM", kinds=["SYSTEM"], question_count=1)
    exam_id = client.post(ATTEMPTS, {"assessment": "evaluacion-ficticia"}, format="json").json()[
        "id"
    ]
    answer(client, exam_id, 0, right_answer(exam_id, 0))

    # Plan Free: totales, tipos y dominio; sistema, región y errores frecuentes son de Plus.
    free = client.get(f"{BASE}/statistics/").json()
    assert free["advanced_locked"] is True
    assert free["by_system"] == free["by_region"] == free["frequent_errors"] == []
    assert free["answered"] == 2
    grant_plus(student)
    before = client.get(f"{BASE}/statistics/").json()
    assert before["advanced_locked"] is False
    client.post(f"{ATTEMPTS}{exam_id}/finish/")
    after = client.get(f"{BASE}/statistics/").json()

    assert before["answered"] == 2
    assert before["correct"] == 1
    assert before["accuracy_percent"] == 50.0
    assert {row["key"] for row in before["by_kind"]} == {"SYSTEM", "REGION"}
    assert before["attempts"] == {"in_progress": 2, "finished": 0, "expired": 0}
    assert len(before["frequent_errors"]) == 1
    assert before["frequent_errors"][0]["errors"] == 1
    assert before["by_system"][0]["name"]["es"].startswith("Sistema")
    assert after["answered"] == 3
    assert after["attempts"]["finished"] == 1
    assert after["recent"][0]["id"] == exam_id
    # Una estructura por pregunta contestada; el examen puede repetir una de la práctica.
    subjects = set(
        AttemptItem.objects.filter(attempt__user__isnull=False, answered_at__isnull=False)
        .values_list("subject_id", flat=True)
        .distinct()
    )
    assert after["mastery"]["seen"] == len(subjects)
