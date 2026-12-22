"""Contenido Plus aplicado en el servidor (ADR 0048): muestra sin Plus, contenido con Plus."""

import json
import uuid
from datetime import timedelta

import pytest
from django.utils import timezone
from rest_framework.test import APIClient

from apps.learning.models import PublishedLearningItem
from tests.anatomy.factories import publish
from tests.institutions.factories import client_for
from tests.learning.factories import make_case, make_lesson, make_tour, make_world
from tests.subscriptions.factories import grant_plus

pytestmark = pytest.mark.django_db


@pytest.fixture
def world(editor, reviewer):
    return make_world(editor, reviewer)


@pytest.fixture
def plus_tour(world, editor, reviewer) -> PublishedLearningItem:
    tour = publish(
        make_tour(world, slug="recorrido-plus-ficticio", access="PLUS"), editor, reviewer
    )
    return PublishedLearningItem.objects.get(item_id=tour.pk)


@pytest.fixture
def client(student) -> APIClient:
    return client_for(student)


def test_plus_activities_are_listed_as_samples(world, editor, reviewer, plus_tour, bare_client):
    publish(make_lesson(world, slug="leccion-libre-ficticia"), editor, reviewer)
    rows = {
        row["slug"]: row for row in bare_client.get("/api/v1/learning/items/").json()["results"]
    }
    assert rows["recorrido-plus-ficticio"]["access"] == "PLUS"
    assert rows["recorrido-plus-ficticio"]["locked"] is True
    assert rows["leccion-libre-ficticia"] == {**rows["leccion-libre-ficticia"], "locked": False}

    sample = bare_client.get("/api/v1/learning/tours/recorrido-plus-ficticio/").json()
    assert sample["locked"] is True
    assert sample["steps"] == []
    assert sample["step_count"] == 2  # se ve cuánto ofrece, no el contenido
    assert sample["structures"]  # las estructuras clave (fichas públicas) siguen visibles


def test_plus_members_get_the_full_activity(client, student, plus_tour) -> None:
    grant_plus(student)
    detail = client.get("/api/v1/learning/tours/recorrido-plus-ficticio/").json()
    assert detail["locked"] is False
    assert len(detail["steps"]) == 2


def test_progress_of_plus_activities_needs_plus(client, student, plus_tour) -> None:
    url = "/api/v1/progress/activities/tours/recorrido-plus-ficticio/"
    response = client.put(url, {"position": 0}, format="json")
    assert response.status_code == 403
    assert response.json()["code"] == "plus_required"
    assert client.post(f"{url}complete/").json()["code"] == "plus_required"
    assert client.delete(url).json()["code"] == "plus_required"
    assert client.get(url).json()["status"] == "NOT_STARTED"

    grant_plus(student)
    assert client.put(url, {"position": 0}, format="json").status_code == 200


def test_offline_sync_rejects_plus_activities_without_plus(client, plus_tour) -> None:
    event = {
        "id": str(uuid.uuid4()),
        "type": "STEP",
        "kind": "TOUR",
        "slug": plus_tour.slug,
        "version": plus_tour.version,
        "position": 0,
        "occurred_at": (timezone.now() - timedelta(minutes=5)).isoformat(),
    }
    results = client.post("/api/v1/progress/sync/", {"events": [event]}, format="json").json()
    assert results["results"][0]["status"] == "REJECTED"
    assert results["results"][0]["reason"] == "plus_required"


def test_extended_clinical_cases_need_plus(client, student, world, editor, reviewer) -> None:
    publish(make_case(world, slug="caso-ampliado-ficticio", access="PLUS"), editor, reviewer)
    attempts = "/api/v1/assessments/attempts/"
    sample = client.get("/api/v1/learning/cases/caso-ampliado-ficticio/").json()
    assert sample["locked"] is True
    assert sample["questions"] == []
    assert sample["presentation"] is None
    denied = client.post(attempts, {"case": "caso-ampliado-ficticio"}, format="json")
    assert denied.status_code == 403
    assert denied.json()["code"] == "plus_required"

    grant_plus(student)
    assert (
        client.post(attempts, {"case": "caso-ampliado-ficticio"}, format="json").status_code == 201
    )


def test_offline_packs_only_carry_samples_of_plus_activities(plus_tour, world, bare_client):
    content = bare_client.get(f"/api/v1/offline/packs/{world.model.pk}/content/")
    assert content.status_code == 200
    data = json.loads(content.content)
    activity = next(row for row in data["activities"] if row["slug"] == plus_tour.slug)
    assert activity["locked"] is True
    assert activity["steps"] == []
