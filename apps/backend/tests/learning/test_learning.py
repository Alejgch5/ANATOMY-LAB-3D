"""Actividades didácticas: escenas, reglas de envío, publicación y API pública (Fase 5).

Todo el contenido es FICTICIO (tests/learning/factories.py).
"""

import uuid

import pytest
from django.test import override_settings
from rest_framework.test import APIClient

from apps.anatomy.models import ContentVersion
from apps.anatomy.services.editorial import EditorialError, apply_transition
from apps.core.editorial import EditorialAction, EditorialStatus
from apps.learning.models import (
    DissectionStep,
    LearningItemStructure,
    Lesson,
    LessonSection,
    PublishedLearningItem,
    TourStop,
)
from apps.learning.scenes import normalize_scene, scene_shape_errors
from tests.anatomy.factories import make_structure, publish

from .factories import World, make_dissection, make_lesson, make_tour, make_world

pytestmark = pytest.mark.django_db


@pytest.fixture
def world(editor, reviewer) -> World:
    return make_world(editor, reviewer)


def submit_errors(item, editor) -> list[str]:
    with pytest.raises(EditorialError) as exc:
        apply_transition(item, EditorialAction.SUBMIT, editor)
    return exc.value.messages


# --- Escenas ---------------------------------------------------------------------------

ID = str(uuid.uuid4())


@pytest.mark.parametrize(
    "scene",
    [
        None,
        {},
        {"view": "ANTERIOR", "focus": [ID], "select": [ID], "hide": [ID]},
        {"isolate": {"ids": [ID], "mode": "ghost"}, "dissection_level": 3, "labels": "all"},
    ],
)
def test_valid_scenes(scene) -> None:
    assert scene_shape_errors(scene) == []


@pytest.mark.parametrize(
    ("scene", "fragment"),
    [
        ([], "objeto JSON"),
        ({"zoom": 2}, "zoom"),
        ({"view": "FRONTAL"}, "FRONTAL"),
        ({"select": ["no-es-un-uuid"]}, "select"),
        ({"hide": ID}, "hide"),
        ({"isolate": {"ids": [ID], "mode": "transparente"}}, "aislamiento"),
        ({"isolate": [ID]}, "isolate"),
        ({"dissection_level": 99}, "dissection_level"),
        ({"dissection_level": True}, "dissection_level"),
        ({"labels": "todas"}, "labels"),
    ],
)
def test_invalid_scenes_explain_the_problem(scene, fragment) -> None:
    errors = scene_shape_errors(scene)
    assert errors
    assert any(fragment in error for error in errors), errors


def test_scenes_are_normalized() -> None:
    upper = ID.upper()
    scene = {"select": [upper, ID], "hide": [], "isolate": {"ids": [], "mode": "hide"}}
    assert normalize_scene(scene) == {"select": [ID]}
    assert normalize_scene({}) is None


# --- Reglas de envío -------------------------------------------------------------------


def test_an_empty_lesson_cannot_be_submitted(world, editor) -> None:
    lesson = Lesson.objects.create(slug="vacia", title_es="[FICTICIO] Vacía", is_fictitious=True)

    errors = submit_errors(lesson, editor)

    assert "Escribe el resumen en español." in errors
    assert "Añade al menos una estructura clave." in errors
    assert "Añade al menos una sección." in errors
    assert "Añade al menos una cita de una fuente bibliográfica." in errors


def test_scene_structures_must_be_in_the_3d_model(world, editor) -> None:
    lesson = make_lesson(world)
    LessonSection.objects.filter(lesson=lesson, order=1).update(
        scene={"select": [str(world.bone.pk)]}
    )

    errors = submit_errors(lesson, editor)

    assert errors == ["Sección 1: la escena menciona estructuras que no están en el modelo 3D."]


def test_a_scene_needs_the_3d_model(world, editor) -> None:
    lesson = make_lesson(world, asset=None)

    assert "Sección 1: una escena 3D necesita el modelo 3D de la actividad." in submit_errors(
        lesson, editor
    )


def test_real_content_cannot_use_fictitious_material(world, editor) -> None:
    lesson = make_lesson(world, is_fictitious=False)

    errors = submit_errors(lesson, editor)

    assert any("ficticia" in error and "Estructuras clave" in error for error in errors)
    assert any("Modelo 3D" in error and "ficticio" in error for error in errors)
    assert any("Sección 2" in error for error in errors)  # la imagen también es ficticia
    assert any("fuente ficticia" in error for error in errors)


def test_unpublished_key_structures_are_refused(world, editor) -> None:
    lesson = make_lesson(world)
    draft = make_structure("Borrador")
    LearningItemStructure.objects.create(item=lesson, structure=draft, order=5)

    errors = submit_errors(lesson, editor)

    assert any("no está publicada" in error for error in errors), errors


def test_a_tour_needs_two_stops_inside_the_model(world, editor) -> None:
    tour = make_tour(world)
    TourStop.objects.filter(tour=tour, order=2).update(structure=world.bone)

    assert submit_errors(tour, editor) == ["Parada 2: la estructura no está en el modelo 3D."]

    TourStop.objects.filter(tour=tour, order=2).delete()
    assert submit_errors(tour, editor) == ["Un recorrido guiado necesita al menos dos paradas."]


def test_a_dissection_cannot_remove_twice_or_identify_what_was_removed(world, editor) -> None:
    guide = make_dissection(world)
    third = DissectionStep.objects.create(
        guide=guide, order=3, title_es="[FICTICIO] Tercero", instructions_es="Paso 3."
    )
    third.remove.add(world.skin)
    third.identify.add(world.skin)

    errors = submit_errors(guide, editor)

    assert any(
        error.startswith("Paso 3:") and "ya se retiró en un paso anterior" in error
        for error in errors
    ), errors
    assert any("no se puede identificar una vez retirada" in error for error in errors), errors


def test_a_dissection_step_must_remove_or_identify_something(world, editor) -> None:
    guide = make_dissection(world)
    DissectionStep.objects.create(
        guide=guide, order=3, title_es="[FICTICIO] Vacío", instructions_es="Paso 3."
    )

    assert submit_errors(guide, editor) == [
        "Paso 3: elige estructuras para retirar o para identificar."
    ]


# --- Publicación -----------------------------------------------------------------------


def test_publishing_a_lesson_creates_the_snapshot_and_the_read_model(
    world, editor, reviewer
) -> None:
    lesson = make_lesson(world, objectives_es="Objetivo uno.\n\n Objetivo dos. ")

    lesson = publish(lesson, editor, reviewer)

    assert lesson.editorial_status == EditorialStatus.PUBLISHED
    assert lesson.version == 1
    published = PublishedLearningItem.objects.get(pk=lesson.pk)
    data = published.data
    assert published.kind == "LESSON"
    assert published.step_count == 2
    assert published.region_code == "arm"
    assert data["objectives"] == {"es": ["Objetivo uno.", "Objetivo dos."], "en": []}
    assert data["structures"][0]["name"]["es"] == "[FICTICIO] Músculo"
    assert data["steps"][0]["scene"] == {"view": "ANTERIOR", "select": [str(world.muscle.pk)]}
    image = data["steps"][1]["image"]
    assert image["alt_text"]["es"] == "[FICTICIO] Esquema de prueba"
    assert image["files"][0]["storage_key"] == "ficticio/esquema.png"
    assert data["citations"][0]["locator"] == "pp. 1-2"
    version = ContentVersion.objects.get(entity_id=lesson.pk)
    assert version.entity_type == "LESSON"
    assert version.snapshot == data


def test_the_reviewer_must_be_another_person(world, editor) -> None:
    lesson = apply_transition(make_lesson(world), EditorialAction.SUBMIT, editor)

    with pytest.raises(EditorialError):
        apply_transition(lesson, EditorialAction.VERIFY, editor)


def test_tour_and_dissection_snapshots_carry_the_effective_scenes(world, editor, reviewer) -> None:
    tour = publish(make_tour(world), editor, reviewer)
    guide = publish(make_dissection(world), editor, reviewer)

    stops = PublishedLearningItem.objects.get(pk=tour.pk).data["steps"]
    nerve, muscle, skin = str(world.nerve.pk), str(world.muscle.pk), str(world.skin.pk)
    assert stops[0]["scene"] == {"select": [nerve], "focus": [nerve]}
    assert stops[0]["title"]["es"] == ""  # la web usa entonces el nombre de la estructura
    assert stops[0]["structure"]["id"] == nerve
    assert stops[1]["scene"] == {"view": "LEFT", "select": [muscle], "focus": [muscle]}

    steps = PublishedLearningItem.objects.get(pk=guide.pk).data["steps"]
    assert steps[0]["scene"] == {"hide": [skin], "focus": [skin]}
    assert steps[1]["scene"]["hide"] == [skin]  # lo retirado sigue retirado
    assert sorted(steps[1]["scene"]["select"]) == sorted([muscle, nerve])
    assert steps[1]["scene"]["view"] == "ANTERIOR"
    assert [ref["id"] for ref in steps[0]["remove"]] == [skin]
    assert str(PublishedLearningItem.objects.get(pk=guide.pk).structure_ids[0]) == muscle


def test_deprecating_removes_the_activity_from_the_read_model(world, editor, reviewer) -> None:
    lesson = publish(make_lesson(world), editor, reviewer)

    lesson = apply_transition(lesson, EditorialAction.DEPRECATE, reviewer, "[FICTICIO] Motivo")

    assert not lesson.is_live
    assert not PublishedLearningItem.objects.filter(pk=lesson.pk).exists()
    assert ContentVersion.objects.filter(entity_id=lesson.pk).count() == 2


# --- API pública -----------------------------------------------------------------------


@pytest.fixture
def published(world, editor, reviewer) -> dict:
    make_lesson(world, slug="borrador")  # no publicada: nunca se lista
    return {
        "lesson": publish(make_lesson(world, slug="leccion-ficticia"), editor, reviewer),
        "tour": publish(make_tour(world, slug="recorrido-ficticio"), editor, reviewer),
        "dissection": publish(
            make_dissection(world, slug="diseccion-ficticia", region_id="upper-limb"),
            editor,
            reviewer,
        ),
    }


def slugs(response) -> list[str]:
    return [entry["slug"] for entry in response.json()["results"]]


def test_only_published_activities_are_listed(published) -> None:
    client = APIClient()

    assert sorted(slugs(client.get("/api/v1/learning/items/"))) == [
        "diseccion-ficticia",
        "leccion-ficticia",
        "recorrido-ficticio",
    ]
    assert slugs(client.get("/api/v1/learning/lessons/")) == ["leccion-ficticia"]
    assert slugs(client.get("/api/v1/learning/tours/")) == ["recorrido-ficticio"]
    assert slugs(client.get("/api/v1/learning/dissections/")) == ["diseccion-ficticia"]


def test_the_list_filters_by_structure_region_level_and_text(published, world) -> None:
    client = APIClient()
    url = "/api/v1/learning/items/"

    by_skin = client.get(url, {"structure": str(world.skin.pk)})
    assert slugs(by_skin) == ["diseccion-ficticia"]  # la piel solo se retira en la disección
    assert sorted(slugs(client.get(url, {"region": "arm"}))) == [
        "leccion-ficticia",
        "recorrido-ficticio",
    ]
    assert len(slugs(client.get(url, {"region": "upper-limb"}))) == 3  # incluye subregiones
    assert slugs(client.get(url, {"kind": "TOUR"})) == ["recorrido-ficticio"]
    assert len(slugs(client.get(url, {"level": "INTRODUCTORY"}))) == 3
    assert len(slugs(client.get(url, {"search": "musculo"}))) == 2  # sin tildes ni mayúsculas


def test_the_summary_has_what_a_catalog_needs(published) -> None:
    entry = APIClient().get("/api/v1/learning/lessons/").json()["results"][0]

    assert entry["kind"] == "LESSON"
    assert entry["title"]["es"].startswith("[FICTICIO]")
    assert entry["region"] == {"code": "arm", "name": entry["region"]["name"]}
    assert entry["step_count"] == 2
    assert entry["is_fictitious"] is True
    assert "steps" not in entry


@override_settings(ANATOMY_ASSETS_BASE_URL="https://cdn.example.com/activos")
def test_the_detail_resolves_image_urls_and_respects_the_kind(published) -> None:
    client = APIClient()

    lesson = client.get("/api/v1/learning/lessons/leccion-ficticia/").json()
    image = lesson["steps"][1]["image"]
    assert image["files"][0]["url"] == "https://cdn.example.com/activos/ficticio/esquema.png"
    assert "storage_key" not in image["files"][0]
    assert lesson["objectives"] == {"es": [], "en": []}
    assert "structure" not in lesson["steps"][0]  # solo en los recorridos

    tour = client.get("/api/v1/learning/tours/recorrido-ficticio/").json()
    assert tour["steps"][0]["structure"]["code"]
    assert tour["objectives"] is None

    assert client.get("/api/v1/learning/tours/leccion-ficticia/").status_code == 404
    assert client.get("/api/v1/learning/lessons/no-existe/").status_code == 404


def test_the_editorial_admin_shows_learning_activities(client, published, editor) -> None:
    client.force_login(editor)
    lesson = published["lesson"]

    assert client.get("/admin/learning/lesson/").status_code == 200
    assert client.get(f"/admin/learning/lesson/{lesson.pk}/change/").status_code == 200
    assert client.get("/admin/learning/dissectionguide/add/").status_code == 200
