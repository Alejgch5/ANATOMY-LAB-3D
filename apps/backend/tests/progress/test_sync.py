"""Sincronización del progreso hecho sin conexión en la app móvil (ADR 0043). Todo FICTICIO."""

import uuid
from datetime import timedelta

import pytest
from django.test import override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from apps.anatomy.services.editorial import apply_transition
from apps.core.editorial import EditorialAction
from apps.learning.models import PublishedLearningItem
from apps.progress import services
from apps.progress.models import (
    LearningProgress,
    MasteryLevel,
    ProgressStatus,
    ProgressSyncEvent,
    StructureMastery,
)
from apps.progress.sync import MAX_EVENTS
from tests.anatomy.factories import publish
from tests.conftest import login
from tests.learning.factories import World, make_case, make_lesson, make_tour, make_world

pytestmark = pytest.mark.django_db
SYNC = "/api/v1/progress/sync/"


@pytest.fixture
def world(editor, reviewer) -> World:
    world = make_world(editor, reviewer)
    publish(make_tour(world, slug="recorrido-sin-conexion"), editor, reviewer)
    publish(make_lesson(world, slug="leccion-sin-conexion"), editor, reviewer)
    publish(make_case(world, slug="caso-con-conexion"), editor, reviewer)
    return world


@pytest.fixture
def tour(world) -> PublishedLearningItem:
    return PublishedLearningItem.objects.get(slug="recorrido-sin-conexion")


@pytest.fixture
def client(api_client, student) -> APIClient:
    access = login(api_client, student.email).json()["access"]
    authenticated = APIClient()
    authenticated.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")
    return authenticated


def step(item: PublishedLearningItem, position: int, minutes_ago: int = 60, **fields) -> dict:
    return {
        "id": str(uuid.uuid4()),
        "type": "STEP",
        "kind": item.kind,
        "slug": item.slug,
        "version": item.version,
        "position": position,
        "occurred_at": (timezone.now() - timedelta(minutes=minutes_ago)).isoformat(),
        **fields,
    }


def done(item: PublishedLearningItem, minutes_ago: int = 30, **fields) -> dict:
    return {
        "id": str(uuid.uuid4()),
        "type": "COMPLETE",
        "kind": item.kind,
        "slug": item.slug,
        "occurred_at": (timezone.now() - timedelta(minutes=minutes_ago)).isoformat(),
        **fields,
    }


def sync(client: APIClient, *events: dict) -> list[dict]:
    response = client.post(SYNC, {"events": list(events)})
    assert response.status_code == 200, response.content
    return response.json()["results"]


def test_requires_a_session(world) -> None:
    assert APIClient().post(SYNC, {"events": []}).status_code == 401


def test_applies_steps_and_completion_with_their_dates(client, student, tour, world) -> None:
    events = [step(tour, 0, minutes_ago=90), step(tour, 1, minutes_ago=80), done(tour, 70)]

    results = sync(client, *events)

    assert [result["status"] for result in results] == ["APPLIED"] * 3
    assert [result["id"] for result in results] == [event["id"] for event in events]
    entry = LearningProgress.objects.get(user=student, item_id=tour.item_id)
    assert entry.status == ProgressStatus.COMPLETED
    assert entry.completed_steps == [0, 1]
    assert abs(entry.completed_at - (timezone.now() - timedelta(minutes=70))) < timedelta(seconds=5)
    assert entry.started_at < entry.completed_at
    key = tour.data["structures"][0]["id"]  # estructura clave del recorrido: el nervio
    assert StructureMastery.objects.get(user=student, structure_id=key).level == (
        MasteryLevel.STUDIED
    )


def test_is_idempotent(client, student, tour) -> None:
    event = step(tour, 0)

    assert sync(client, event)[0]["status"] == "APPLIED"
    again = sync(client, event, event)

    assert [result["status"] for result in again] == ["DUPLICATE", "DUPLICATE"]
    assert (again[0]["previous"], again[0]["reason"]) == ("APPLIED", None)
    assert ProgressSyncEvent.objects.filter(user=student).count() == 1
    assert LearningProgress.objects.get(user=student).completed_steps == [0]


def test_rejections_are_explained(client, student, tour, world) -> None:
    lesson = PublishedLearningItem.objects.get(slug="leccion-sin-conexion")
    case = PublishedLearningItem.objects.get(slug="caso-con-conexion")
    events = [
        step(tour, 0, version=tour.version + 1),
        step(tour, 999),
        step(tour, 0, minutes_ago=-60),
        step(tour, 0, minutes_ago=60 * 24 * 31),
        done(lesson, slug="ya-no-existe"),
    ]

    results = sync(client, *events)

    assert [(result["status"], result["reason"]) for result in results] == [
        ("REJECTED", "stale_version"),
        ("REJECTED", "step_out_of_range"),
        ("REJECTED", "future"),
        ("REJECTED", "too_old"),
        ("REJECTED", "not_published"),
    ]
    assert not LearningProgress.objects.filter(user=student).exists()
    # Reenviado (la app perdió la respuesta): repetido, con el resultado y el motivo de entonces.
    again = sync(client, events[0])[0]
    assert (again["status"], again["previous"], again["reason"]) == (
        "DUPLICATE",
        "REJECTED",
        "stale_version",
    )
    # Los casos clínicos se resuelven en el servidor: no admiten progreso sincronizado.
    response = client.post(SYNC, {"events": [done(case)]})
    assert response.status_code == 400


def test_completion_is_accepted_after_a_new_version(
    client, student, tour, world, editor, reviewer
) -> None:
    event = done(tour)
    revision = apply_transition(tour.item.guidedtour, EditorialAction.REVISE, editor)
    publish(revision, editor, reviewer)  # versión nueva de la misma actividad
    assert PublishedLearningItem.objects.get(slug=tour.slug).version == tour.version + 1

    assert sync(client, event)[0]["status"] == "APPLIED"
    assert LearningProgress.objects.get(user=student).status == ProgressStatus.COMPLETED


def test_older_events_never_move_progress_backwards(client, student, tour, world) -> None:
    services.record_step(student, tour, 1)
    before = LearningProgress.objects.get(user=student).last_activity_at
    seen = StructureMastery.objects.filter(user=student).values_list("last_seen_at", flat=True)
    latest_seen = max(seen)

    assert sync(client, step(tour, 0, minutes_ago=120))[0]["status"] == "APPLIED"

    entry = LearningProgress.objects.get(user=student)
    assert entry.last_activity_at == before
    assert entry.completed_steps == [0, 1]
    assert (
        max(StructureMastery.objects.filter(user=student).values_list("last_seen_at", flat=True))
        == latest_seen
    )


def test_validates_the_batch(client, tour) -> None:
    incomplete = step(tour, 0)
    del incomplete["version"]

    assert client.post(SYNC, {"events": []}).status_code == 400
    assert client.post(SYNC, {"events": [incomplete]}).status_code == 400
    too_many = [step(tour, 0) for _ in range(MAX_EVENTS + 1)]
    assert client.post(SYNC, {"events": too_many}).status_code == 400


def test_events_belong_to_their_user(client, api_client, student, editor, tour) -> None:
    event = step(tour, 0)
    sync(client, event)
    access = login(api_client, editor.email).json()["access"]
    other = APIClient()
    other.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")

    # El mismo identificador de otro usuario es otro evento.
    assert sync(other, event)[0]["status"] == "APPLIED"
    assert LearningProgress.objects.filter(item_id=tour.item_id).count() == 2


@override_settings(ACCOUNTS_REQUIRE_VERIFIED_EMAIL=True)
def test_unverified_accounts_cannot_sync(client, tour) -> None:
    response = client.post(SYNC, {"events": [step(tour, 0)]})

    assert response.status_code == 403


def test_a_simultaneous_copy_of_the_event_counts_as_duplicate(client, student, tour) -> None:
    from unittest import mock

    from django.db import IntegrityError

    with mock.patch.object(ProgressSyncEvent.objects, "create", side_effect=IntegrityError):
        results = sync(client, step(tour, 0))

    assert results[0]["status"] == "DUPLICATE"
    assert results[0]["previous"] is None
    assert not LearningProgress.objects.filter(user=student).exists()
