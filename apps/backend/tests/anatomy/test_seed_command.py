"""Comando seed_fictitious_content: solo donde se permiten datos ficticios."""

import json
from io import StringIO
from pathlib import Path

import pytest
from django.core.management import CommandError, call_command
from django.test import override_settings

from apps.anatomy.management.commands import seed_fictitious_content
from apps.anatomy.models import PublishedRelationship, PublishedStructure
from apps.learning.models import PublishedLearningItem

pytestmark = pytest.mark.django_db

MODEL_DATA = json.loads(Path(seed_fictitious_content.MODEL_DATA).read_text(encoding="utf-8"))


@override_settings(ANATOMY_ASSETS_BASE_URL="/dev-assets")
def test_seed_creates_published_fictitious_content(bare_client) -> None:
    call_command("seed_fictitious_content", stdout=StringIO())

    assert PublishedStructure.objects.filter(is_fictitious=True).count() == 12
    assert PublishedRelationship.objects.count() == 20
    assert not PublishedStructure.objects.exclude(name_es__startswith="[FICTICIO]").exists()
    assert PublishedStructure.objects.get(name_es="[FICTICIO] Piel de ejemplo").layer == "SKIN"
    models = {"type": "MODEL_3D"}  # la lista completa incluye también la imagen del esquema
    assets = bare_client.get("/api/v1/anatomy/assets/", models).json()["results"]
    manifest = bare_client.get(f"/api/v1/anatomy/assets/{assets[0]['id']}/manifest/").json()
    assert manifest["is_fictitious"] is True
    assert manifest["asset"]["lods"] == ["HIGH", "LOW"]
    assert manifest["asset"]["layer"] is None
    files = {item["lod"]: item for item in manifest["asset"]["files"]}
    for expected in MODEL_DATA["files"]:
        served = files[expected["lod"]]
        assert served["url"] == f"/dev-assets/{expected['storage_key']}"
        assert served["size_bytes"] == expected["size_bytes"]
        assert served["checksum_sha256"] == expected["checksum_sha256"]
    assert files["LOW"]["compression"] == "draco"
    nodes = {item["node"]: item for item in manifest["nodes"]}
    assert set(nodes) == {item["node"] for item in MODEL_DATA["nodes"]}
    assert len(nodes) == 20
    assert nodes["skin_example_L"]["laterality"] == "LEFT"
    assert nodes["skin_example_L"]["layer"] == "SKIN"
    assert nodes["vein_example_R"]["layer"] == "VEINS"
    assert not set(MODEL_DATA["unmapped_nodes"]) & set(nodes)


def test_seed_fills_the_cards_needed_by_the_first_demo(bare_client) -> None:
    call_command("seed_fictitious_content", stdout=StringIO())
    base = "/api/v1/anatomy/structures"

    def find(name: str) -> dict:
        return bare_client.get(f"{base}/?search={name}").json()["results"][0]

    nerve = find("nervio de ejemplo")
    card = bare_client.get(f"{base}/{nerve['id']}/").json()
    assert card["details"]["kind"] == "nerve"
    assert card["details"]["fiber_type"] == "MIXED"
    assert card["details"]["trajectory"]["es"].startswith("[FICTICIO] Trayecto de ejemplo")
    assert card["names"]["la"]["preferred"] == "[FICTICIO] Nervus exempli"
    assert card["function"]["es"].startswith("[FICTICIO]")
    relations = bare_client.get(f"{base}/{nerve['id']}/relations/?type=INNERVATES").json()
    innervated = {
        (item["related_structure"]["name"]["es"], item["modality"]) for item in relations["results"]
    }
    assert innervated == {
        ("[FICTICIO] Músculo de ejemplo A", "MOTOR"),
        ("[FICTICIO] Músculo de ejemplo B", "MOTOR"),
        ("[FICTICIO] Piel de ejemplo", "SENSORY"),
    }

    muscle = bare_client.get(f"{base}/{find('músculo de ejemplo A')['id']}/").json()
    assert muscle["details"]["action"]["es"].startswith("[FICTICIO] Acción de ejemplo A")
    assert [parent["name"]["es"] for parent in muscle["parents"]] == [
        "[FICTICIO] Compartimento de ejemplo"
    ]
    origin = bare_client.get(f"{base}/{muscle['id']}/relations/?type=ORIGINATES_FROM").json()[
        "results"
    ][0]
    assert origin["related_landmark"]["name"]["es"] == "[FICTICIO] Accidente de ejemplo"

    joint = bare_client.get(f"{base}/{find('articulación de ejemplo')['id']}/").json()
    assert joint["details"]["synovial_subtype"] == "HINGE"
    assert len(joint["details"]["articular_surfaces"]) == 2
    bone = bare_client.get(f"{base}/{find('hueso de ejemplo A')['id']}/").json()
    assert {landmark["type"] for landmark in bone["landmarks"]} == {
        "PROCESS",
        "FACE",
        "BORDER",
        "ARTICULAR_SURFACE",
    }


@override_settings(ANATOMY_ASSETS_BASE_URL="/dev-assets")
def test_seed_publishes_the_learning_content_and_the_library(bare_client) -> None:
    call_command("seed_fictitious_content", stdout=StringIO())

    items = bare_client.get("/api/v1/learning/items/").json()["results"]
    assert sorted((item["kind"], item["slug"], item["step_count"]) for item in items) == [
        ("CASE", "ficticio-caso-nervio", 2),
        ("DISSECTION", "ficticio-diseccion-brazo", 3),
        ("LESSON", "ficticio-leccion-brazo", 4),
        ("LESSON", "ficticio-leccion-capas", 3),
        ("TOUR", "ficticio-recorrido-nervio", 4),
    ]
    assert all(item["is_fictitious"] for item in items)
    # La lección de capas es la actividad FICTICIA del plan Plus: sin el plan, solo la muestra.
    assert {item["slug"]: item["access"] for item in items}["ficticio-leccion-capas"] == "PLUS"
    layers = bare_client.get("/api/v1/learning/lessons/ficticio-leccion-capas/").json()
    assert (layers["locked"], layers["steps"], layers["step_count"]) == (True, [], 3)
    dissection = bare_client.get("/api/v1/learning/dissections/ficticio-diseccion-brazo/").json()
    assert "NO es un protocolo de disección validado" in dissection["summary"]["es"]
    assert len(dissection["steps"][2]["scene"]["hide"]) == 2  # piel y fascia ya retiradas
    lesson = bare_client.get("/api/v1/learning/lessons/ficticio-leccion-brazo/").json()
    image = lesson["steps"][3]["image"]
    data = MODEL_DATA["images"][0]
    assert image["files"][0]["url"] == f"/dev-assets/{data['storage_key']}"
    assert image["alt_text"]["es"].startswith("[FICTICIO]")

    images = bare_client.get("/api/v1/anatomy/assets/", {"type": "IMAGE"}).json()["results"]
    assert [entry["title"] for entry in images] == ["[FICTICIO] Esquema de ejemplo del brazo"]
    assert images[0]["files"][0]["size_bytes"] == data["size_bytes"]
    # El visor solo recibe modelos 3D: la imagen no tiene manifiesto.
    assert bare_client.get(f"/api/v1/anatomy/assets/{images[0]['id']}/manifest/").status_code == 404
    assert bare_client.get("/api/v1/anatomy/terms/").json()["count"] > 12
    manual = bare_client.get("/api/v1/references/sources/").json()["results"][0]
    assert (manual["structure_count"], manual["activity_count"]) == (12, 5)
    case = bare_client.get("/api/v1/learning/cases/ficticio-caso-nervio/").json()
    assert case["presentation"]["es"].startswith("[FICTICIO] Paciente inventado")
    assert [len(question["options"]) for question in case["questions"]] == [3, 4]


def test_seed_refuses_to_duplicate_and_can_reset() -> None:
    call_command("seed_fictitious_content", stdout=StringIO())

    with pytest.raises(CommandError):
        call_command("seed_fictitious_content", stdout=StringIO())
    call_command("seed_fictitious_content", "--reset", stdout=StringIO())
    assert PublishedStructure.objects.count() == 12
    assert PublishedLearningItem.objects.count() == 5


@override_settings(ANATOMY_ALLOW_FICTITIOUS_CONTENT=False)
def test_seed_refuses_to_run_where_fictitious_data_is_not_allowed() -> None:
    with pytest.raises(CommandError):
        call_command("seed_fictitious_content")
