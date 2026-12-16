"""Progreso del estudiante: pasos, completar, reiniciar, panel, recomendaciones y privacidad.

Todo el contenido es FICTICIO (tests/learning/factories.py).
"""

import pytest
from rest_framework.test import APIClient

from apps.learning.models import PublishedLearningItem
from apps.progress.models import LearningProgress, MasteryLevel, StructureMastery
from tests.anatomy.factories import publish
from tests.conftest import login
from tests.learning.factories import World, make_dissection, make_lesson, make_tour, make_world

pytestmark = pytest.mark.django_db
BASE = "/api/v1/progress"


@pytest.fixture
def world(editor, reviewer) -> World:
    return make_world(editor, reviewer)


@pytest.fixture
def activities(world, editor, reviewer) -> dict:
    return {
        "lesson": publish(make_lesson(world, slug="leccion-ficticia"), editor, reviewer),
        "tour": publish(make_tour(world, slug="recorrido-ficticio"), editor, reviewer),
        "dissection": publish(
            make_dissection(world, slug="diseccion-ficticia", region_id="forearm"),
            editor,
            reviewer,
        ),
    }


@pytest.fixture
def client(api_client, student) -> APIClient:
    access = login(api_client, student.email).json()["access"]
    authenticated = APIClient()
    authenticated.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")
    return authenticated


TOUR = f"{BASE}/activities/tours/recorrido-ficticio/"


def test_progress_requires_a_session(activities) -> None:
    anonymous = APIClient()

    assert anonymous.get(f"{BASE}/dashboard/").status_code == 401
    assert anonymous.put(TOUR, {"position": 0}).status_code == 401
    assert anonymous.get(f"{BASE}/structures/").status_code == 401


def test_an_activity_not_started_reports_it(client, activities) -> None:
    body = client.get(TOUR).json()

    assert body["status"] == "NOT_STARTED"
    assert body["completed_steps"] == []
    assert body["step_count"] == 2
    assert body["item"]["slug"] == "recorrido-ficticio"


def test_recording_steps_keeps_the_position_and_marks_structures_seen(
    client, activities, world, student
) -> None:
    first = client.put(TOUR, {"position": 0}, format="json")
    second = client.put(TOUR, {"position": 1}, format="json")
    back = client.put(TOUR, {"position": 0}, format="json")

    assert first.status_code == second.status_code == back.status_code == 200
    body = back.json()
    assert body["status"] == "IN_PROGRESS"
    assert body["position"] == 0
    assert body["completed_steps"] == [0, 1]
    assert body["item_version"] == 1
    seen = StructureMastery.objects.filter(user=student)
    assert {str(entry.structure_id) for entry in seen} == {
        str(world.nerve.pk),
        str(world.muscle.pk),
    }
    assert {entry.level for entry in seen} == {MasteryLevel.SEEN}


def test_steps_outside_the_activity_are_refused(client, activities) -> None:
    response = client.put(TOUR, {"position": 2}, format="json")

    assert response.status_code == 400
    assert response.json()["errors"]["position"] == ["Este paso no existe."]
    assert client.put(TOUR, {"position": -1}, format="json").status_code == 400
    assert (
        client.put(f"{BASE}/activities/lessons/recorrido-ficticio/", {"position": 0}).status_code
        == 404
    )


def test_completing_marks_key_structures_as_studied_once(client, activities, world, student):
    url = f"{BASE}/activities/dissections/diseccion-ficticia/complete/"

    first = client.post(url)
    again = client.post(url)

    assert first.status_code == again.status_code == 200
    assert again.json()["status"] == "COMPLETED"
    assert again.json()["completion_count"] == 1
    mastery = StructureMastery.objects.get(user=student, structure=world.muscle)
    assert mastery.level == MasteryLevel.STUDIED
    assert mastery.times_studied == 1
    assert client.get(url).status_code == 405


def test_restarting_keeps_the_history(client, activities, world, student) -> None:
    complete = f"{TOUR}complete/"
    client.put(TOUR, {"position": 1}, format="json")
    client.post(complete)

    restarted = client.delete(TOUR).json()

    assert restarted["status"] == "IN_PROGRESS"
    assert restarted["position"] == 0
    assert restarted["completed_steps"] == []
    assert restarted["completion_count"] == 1
    assert restarted["completed_at"] is not None
    client.post(complete)
    mastery = StructureMastery.objects.get(user=student, structure=world.nerve)
    assert mastery.times_studied == 2
    assert LearningProgress.objects.get(user=student).completion_count == 2


def test_the_dashboard_summarizes_and_recommends(client, activities) -> None:
    client.put(TOUR, {"position": 0}, format="json")
    client.post(f"{BASE}/activities/lessons/leccion-ficticia/complete/")

    body = client.get(f"{BASE}/dashboard/").json()

    assert body["totals"]["TOUR"] == {"available": 1, "in_progress": 1, "completed": 0}
    assert body["totals"]["LESSON"] == {"available": 1, "in_progress": 0, "completed": 1}
    assert body["structures"]["studied"] == 1
    assert [entry["item"]["slug"] for entry in body["continue"]] == ["recorrido-ficticio"]
    assert [entry["item"]["slug"] for entry in body["recent"]] == ["leccion-ficticia"]
    # La lección (brazo) fue lo último: la disección (antebrazo) no es de la misma región,
    # pero comparte el músculo estudiado.
    assert [(entry["item"]["slug"], entry["reason"]) for entry in body["recommendations"]] == [
        ("diseccion-ficticia", "RELATED_STRUCTURES")
    ]


def test_new_users_get_introductory_recommendations(client, activities) -> None:
    body = client.get(f"{BASE}/dashboard/").json()

    assert {entry["reason"] for entry in body["recommendations"]} == {"NEW"}
    assert len(body["recommendations"]) == 3
    assert body["continue"] == body["recent"] == []


def test_history_and_structures_only_show_the_users_own_data(
    client, activities, editor, api_client
) -> None:
    client.put(TOUR, {"position": 0}, format="json")
    other = APIClient()
    other.credentials(
        HTTP_AUTHORIZATION=f"Bearer {login(api_client, editor.email).json()['access']}"
    )

    assert other.get(f"{BASE}/activities/").json()["count"] == 0
    assert other.get(f"{BASE}/structures/").json()["count"] == 0
    assert other.get(TOUR).json()["status"] == "NOT_STARTED"
    history = client.get(f"{BASE}/activities/").json()
    assert [entry["item"]["slug"] for entry in history["results"]] == ["recorrido-ficticio"]
    structures = client.get(f"{BASE}/structures/", {"level": "SEEN"}).json()
    assert structures["count"] == 1  # la primera parada solo muestra el nervio
    assert structures["results"][0]["structure"]["name"]["es"].startswith("[FICTICIO]")


def test_progress_survives_when_an_activity_is_withdrawn(client, activities, reviewer) -> None:
    from apps.anatomy.services.editorial import apply_transition
    from apps.core.editorial import EditorialAction

    client.put(TOUR, {"position": 0}, format="json")
    apply_transition(activities["tour"], EditorialAction.DEPRECATE, reviewer, "[FICTICIO] Motivo")

    history = client.get(f"{BASE}/activities/").json()["results"]
    assert history[0]["item"] is None  # ya no está publicada, pero el historial se conserva
    assert not PublishedLearningItem.objects.filter(slug="recorrido-ficticio").exists()
    assert client.get(TOUR).status_code == 404
