"""Comando export_static_edition: el contenido público para la web sin servidor (ADR 0056)."""

import json
from io import StringIO
from pathlib import Path
from typing import Any

import pytest
from django.core.management import CommandError, call_command
from django.test import override_settings

from apps.anatomy.models import PublishedStructure, PublishedTerm
from apps.core.management.commands.export_static_edition import shard_of
from apps.learning.models import PublishedLearningItem

pytestmark = pytest.mark.django_db

SHARDS = 4


def read(path: Path) -> Any:
    return json.loads(path.read_text(encoding="utf-8"))


@pytest.fixture
def exported(tmp_path: Path) -> Path:
    call_command("seed_fictitious_content", stdout=StringIO())
    output = tmp_path / "datos"
    call_command("export_static_edition", output=output, shards=SHARDS, stdout=StringIO())
    return output


def test_export_writes_every_file_and_every_card_shard(exported: Path) -> None:
    index = read(exported / "indice.json")
    assert index["format"] == 1
    assert index["shards"] == SHARDS
    assert index["assets_base_url"] == "modelos"
    assert index["counts"]["structures"] == PublishedStructure.objects.count() == 12
    assert index["counts"]["activities"] == PublishedLearningItem.objects.count()
    assert sorted(path.name for path in exported.iterdir()) == [
        "actividades.json",
        "activos.json",
        "catalogos.json",
        "estructuras.json",
        "fichas",
        "fuentes.json",
        "indice.json",
        "manifiestos",
        "terminos.json",
    ]
    # Todos los grupos, también los vacíos: una ficha que no existe es un 404, no un fallo.
    assert sorted(path.name for path in (exported / "fichas").iterdir()) == [
        f"{shard:03d}.json" for shard in range(SHARDS)
    ]


@override_settings(ANATOMY_ASSETS_BASE_URL="modelos")
def test_payloads_are_exactly_the_api_responses(exported: Path, bare_client) -> None:
    structures = read(exported / "estructuras.json")
    listing = bare_client.get("/api/v1/anatomy/structures/", {"page_size": 100}).json()
    assert structures["items"] == listing["results"]  # mismo contenido y mismo orden
    for item in structures["items"]:
        files = read(exported / "fichas" / f"{shard_of(item['id'], SHARDS):03d}.json")[item["id"]]
        base = f"/api/v1/anatomy/structures/{item['id']}"
        assert files["card"] == bare_client.get(f"{base}/").json()
        assert files["assets"] == bare_client.get(f"{base}/assets/").json()
        relations = bare_client.get(f"{base}/relations/", {"page_size": 100}).json()
        assert files["relations"] == relations["results"]

    catalogs = read(exported / "catalogos.json")
    assert catalogs["systems"] == bare_client.get("/api/v1/anatomy/systems/").json()
    assert catalogs["plans"] == bare_client.get("/api/v1/billing/plans/").json()
    assert list(catalogs["terms_index"]) == ["", "es", "en", "la"]
    assert catalogs["errors"]["es"]["not_found"] == {
        "code": "not_found",
        "detail": "No encontrado.",
    }
    assert catalogs["errors"]["en"]["invalid_page"]["detail"] == "Invalid page."


def test_auxiliary_fields_line_up_with_the_items(exported: Path) -> None:
    structures = read(exported / "estructuras.json")
    by_id = {str(p.structure_id): p for p in PublishedStructure.objects.all()}
    for item, aux in zip(structures["items"], structures["aux"], strict=True):
        published = by_id[item["id"]]
        assert aux[:6] == [
            published.search_text,
            published.system_codes,
            published.region_codes,
            published.structure_type,
            published.layer,
            published.code,
        ]
    terms = read(exported / "terminos.json")
    assert len(terms["items"]) == PublishedTerm.objects.count()
    for item, (initial, normalized) in zip(terms["items"], terms["aux"], strict=True):
        assert normalized.startswith(initial) or initial == "#"
        assert item["text"]


def test_model_files_are_relative_to_the_page(exported: Path) -> None:
    manifests = list((exported / "manifiestos").iterdir())
    assert len(manifests) == 1  # el modelo FICTICIO; la imagen no tiene manifiesto
    files = read(manifests[0])["asset"]["files"]
    assert files
    assert all(file["url"].startswith("modelos/ficticio/") for file in files)


def test_nothing_private_is_exported(exported: Path) -> None:
    for path in exported.rglob("*.json"):
        assert "@" not in path.read_text(encoding="utf-8"), path.name


def test_it_replaces_a_previous_export_but_never_another_folder(
    exported: Path, tmp_path: Path
) -> None:
    (exported / "fichas" / "999.json").write_text("{}", encoding="utf-8")
    call_command("export_static_edition", output=exported, shards=SHARDS, stdout=StringIO())
    assert not (exported / "fichas" / "999.json").exists()

    other = tmp_path / "otra"
    other.mkdir()
    (other / "importante.txt").write_text("no tocar", encoding="utf-8")
    with pytest.raises(CommandError, match="no está vacía"):
        call_command("export_static_edition", output=other, stdout=StringIO())
    assert (other / "importante.txt").read_text(encoding="utf-8") == "no tocar"


def test_shards_must_be_between_1_and_256(tmp_path: Path) -> None:
    with pytest.raises(CommandError, match="--shards"):
        call_command("export_static_edition", output=tmp_path / "x", shards=0, stdout=StringIO())
