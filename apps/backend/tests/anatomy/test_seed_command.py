"""Comando seed_fictitious_content: solo donde se permiten datos ficticios."""

import json
from io import StringIO
from pathlib import Path

import pytest
from django.core.management import CommandError, call_command
from django.test import override_settings

from apps.anatomy.management.commands import seed_fictitious_content
from apps.anatomy.models import PublishedRelationship, PublishedStructure

pytestmark = pytest.mark.django_db

MODEL_DATA = json.loads(Path(seed_fictitious_content.MODEL_DATA).read_text(encoding="utf-8"))


@override_settings(ANATOMY_ASSETS_BASE_URL="/dev-assets")
def test_seed_creates_published_fictitious_content(bare_client) -> None:
    call_command("seed_fictitious_content", stdout=StringIO())

    assert PublishedStructure.objects.filter(is_fictitious=True).count() == 10
    assert PublishedRelationship.objects.count() == 9
    assert not PublishedStructure.objects.exclude(name_es__startswith="[FICTICIO]").exists()
    assert PublishedStructure.objects.get(name_es="[FICTICIO] Piel de ejemplo").layer == "SKIN"
    assets = bare_client.get("/api/v1/anatomy/assets/").json()["results"]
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
    assert len(nodes) == 18
    assert nodes["skin_example_L"]["laterality"] == "LEFT"
    assert nodes["skin_example_L"]["layer"] == "SKIN"
    assert nodes["vein_example_R"]["layer"] == "VEINS"
    assert not set(MODEL_DATA["unmapped_nodes"]) & set(nodes)


def test_seed_refuses_to_duplicate_and_can_reset() -> None:
    call_command("seed_fictitious_content", stdout=StringIO())

    with pytest.raises(CommandError):
        call_command("seed_fictitious_content", stdout=StringIO())
    call_command("seed_fictitious_content", "--reset", stdout=StringIO())
    assert PublishedStructure.objects.count() == 10


@override_settings(ANATOMY_ALLOW_FICTITIOUS_CONTENT=False)
def test_seed_refuses_to_run_where_fictitious_data_is_not_allowed() -> None:
    with pytest.raises(CommandError):
        call_command("seed_fictitious_content")
