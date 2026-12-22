"""Paquetes sin conexión de la app móvil (ADR 0043). Todo el contenido es FICTICIO."""

import gzip
import hashlib
import json

import pytest
from django.core.cache import cache
from rest_framework.test import APIClient

from apps.assets.choices import AssetStatus
from apps.learning.choices import LearningKind
from apps.offline.api import etag_matches
from apps.offline.packs import FORMAT_VERSION
from tests.anatomy.factories import publish
from tests.learning.factories import (
    World,
    make_case,
    make_dissection,
    make_lesson,
    make_tour,
    make_world,
)

pytestmark = pytest.mark.django_db

PACKS = "/api/v1/offline/packs/"
ANATOMY = "/api/v1/anatomy"


@pytest.fixture
def world(editor, reviewer) -> World:
    world = make_world(editor, reviewer)
    publish(make_lesson(world, slug="leccion-del-paquete"), editor, reviewer)
    publish(make_tour(world, slug="recorrido-del-paquete"), editor, reviewer)
    publish(make_dissection(world, slug="diseccion-del-paquete"), editor, reviewer)
    publish(make_case(world, slug="caso-fuera-del-paquete"), editor, reviewer)
    return world


def content_of(client: APIClient, world: World) -> tuple[bytes, dict]:
    response = client.get(f"{PACKS}{world.model.pk}/content/")
    assert response.status_code == 200
    body = response.content
    return body, json.loads(body)


def test_lists_only_approved_3d_models_with_their_versions(bare_client, world: World) -> None:
    response = bare_client.get(PACKS)

    assert response.status_code == 200
    packs = response.json()
    assert [pack["id"] for pack in packs] == [str(world.model.pk)]  # la imagen no es un paquete
    pack = packs[0]
    body, _content = content_of(bare_client, world)
    assert pack["content_version"] == hashlib.sha256(body).hexdigest()
    assert pack["content_bytes"] == len(body)
    assert pack["structures"] == 3  # piel, músculo y nervio tienen nodo; el hueso no
    assert pack["activities"] == 3  # el caso clínico se resuelve en el servidor
    assert pack["format_version"] == FORMAT_VERSION
    assert pack["asset_version"] == world.model.version
    assert pack["files"][0]["lod"] == "HIGH"
    assert pack["provenance"]["code"] == world.model.provenance.code
    assert bare_client.get(f"{PACKS}{world.model.pk}/").json() == pack


def test_unknown_or_unapproved_models_are_not_packs(bare_client, world: World) -> None:
    assert bare_client.get(f"{PACKS}{world.image.pk}/").status_code == 404
    assert bare_client.get(f"{PACKS}{world.image.pk}/content/").status_code == 404
    world.model.status = AssetStatus.RETIRED
    world.model.save(update_fields=["status"])

    assert bare_client.get(PACKS).json() == []
    assert bare_client.get(f"{PACKS}{world.model.pk}/").status_code == 404


def test_content_matches_what_the_api_serves(bare_client, world: World) -> None:
    _body, content = content_of(bare_client, world)

    assert content["format_version"] == FORMAT_VERSION
    assert content["asset_id"] == str(world.model.pk)
    manifest = bare_client.get(f"{ANATOMY}/assets/{world.model.pk}/manifest/").json()
    assert content["manifest"] == manifest
    cards = {card["id"]: card for card in content["structures"]}
    assert set(cards) == {str(world.skin.pk), str(world.muscle.pk), str(world.nerve.pk)}
    for structure_id, card in cards.items():
        assert card == bare_client.get(f"{ANATOMY}/structures/{structure_id}/").json()
        relations = bare_client.get(f"{ANATOMY}/structures/{structure_id}/relations/").json()
        assert content["relations"][structure_id] == relations["results"]
    slugs = {activity["slug"]: activity for activity in content["activities"]}
    assert set(slugs) == {"leccion-del-paquete", "recorrido-del-paquete", "diseccion-del-paquete"}
    lesson = bare_client.get("/api/v1/learning/lessons/leccion-del-paquete/").json()
    assert slugs["leccion-del-paquete"] == lesson
    assert {activity["kind"] for activity in content["activities"]} == {
        LearningKind.LESSON,
        LearningKind.TOUR,
        LearningKind.DISSECTION,
    }
    systems = bare_client.get(f"{ANATOMY}/systems/").json()
    assert content["systems"] == systems
    assert content["regions"] == bare_client.get(f"{ANATOMY}/regions/").json()
    types = bare_client.get(f"{ANATOMY}/relationship-types/").json()
    assert content["relationship_types"] == types


def test_content_is_compressed_and_identified_by_its_hash(bare_client, world: World) -> None:
    response = bare_client.get(f"{PACKS}{world.model.pk}/content/", HTTP_ACCEPT_ENCODING="gzip")

    assert response["Content-Encoding"] == "gzip"
    body = gzip.decompress(response.content)
    version = hashlib.sha256(body).hexdigest()
    assert response["X-Content-SHA256"] == version
    assert version in response["ETag"]
    same = bare_client.get(f"{PACKS}{world.model.pk}/content/", HTTP_IF_NONE_MATCH=f'"{version}"')
    assert same.status_code == 304
    weak = bare_client.get(f"{PACKS}{world.model.pk}/content/", HTTP_IF_NONE_MATCH=f'W/"{version}"')
    assert weak.status_code == 304
    other = bare_client.get(f"{PACKS}{world.model.pk}/content/", HTTP_IF_NONE_MATCH='"otra"')
    assert other.status_code == 200


def test_etag_comparison() -> None:
    assert etag_matches('"abc"', "abc")
    assert etag_matches('W/"abc"', "abc")
    assert etag_matches('"x", W/"abc"', "abc")
    assert etag_matches("*", "abc")
    assert not etag_matches('"abd"', "abc")
    assert not etag_matches(None, "abc")
    assert not etag_matches("", "abc")


def test_the_version_changes_when_the_content_changes(
    bare_client, world: World, editor, reviewer
) -> None:
    before = bare_client.get(f"{PACKS}{world.model.pk}/").json()["content_version"]
    publish(make_lesson(world, slug="leccion-nueva"), editor, reviewer)

    # Dentro del tiempo de la caché, el paquete no cambia...
    assert bare_client.get(f"{PACKS}{world.model.pk}/").json()["content_version"] == before
    cache.clear()
    # ...y al regenerarse, la versión es otra.
    after = bare_client.get(f"{PACKS}{world.model.pk}/").json()
    assert after["content_version"] != before
    assert after["activities"] == 4


def test_relations_and_hierarchy_match_the_api(bare_client, editor, reviewer) -> None:
    from tests.assessments.factories import make_lab

    lab = make_lab(editor, reviewer)
    response = bare_client.get(f"{PACKS}{lab.model.pk}/content/")
    content = json.loads(response.content)

    cards = {card["id"]: card for card in content["structures"]}
    assert len(cards) == 12
    # La parte del órgano tiene nodo; el órgano no, pero aparece como su padre.
    part = cards[lab.id("organ_part")]
    assert [parent["id"] for parent in part["parents"]] == [lab.id("organ")]
    assert part == bare_client.get(f"{ANATOMY}/structures/{lab.id('organ_part')}/").json()
    with_relations = 0
    for structure_id in cards:
        api = bare_client.get(f"{ANATOMY}/structures/{structure_id}/relations/").json()
        assert content["relations"][structure_id] == api["results"]
        with_relations += bool(api["results"])
    assert with_relations >= 8
