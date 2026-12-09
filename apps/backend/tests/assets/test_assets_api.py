"""API pública de activos 3D: solo aprobados; nodos verificados; manifiesto."""

import pytest

from apps.assets.choices import Laterality, MappingStatus
from apps.assets.models import AssetStructureMapping
from apps.assets.services import approve_asset, approve_provenance, set_mapping_status
from tests.anatomy.factories import make_structure, publish

from .factories import make_asset, make_provenance

pytestmark = pytest.mark.django_db
BASE = "/api/v1/anatomy"


@pytest.fixture
def scene(editor, reviewer, superuser):
    provenance = approve_provenance(make_provenance(), superuser)
    approved = approve_asset(make_asset(provenance, title="[FICTICIO] Miembro superior"), editor)
    proposed = make_asset(provenance, title="[FICTICIO] Propuesto")
    muscle = publish(make_structure("Músculo con modelo"), editor, reviewer)
    for node, side in (("m_left", Laterality.LEFT), ("m_right", Laterality.RIGHT)):
        mapping = AssetStructureMapping.objects.create(
            asset=approved, node_name=node, structure=muscle, laterality=side
        )
        set_mapping_status(mapping, editor, MappingStatus.VERIFIED)
    return {"approved": approved, "proposed": proposed, "muscle": muscle}


def test_asset_list_only_shows_approved_assets(bare_client, scene) -> None:
    body = bare_client.get(f"{BASE}/assets/").json()

    assert [item["title"] for item in body["results"]] == ["[FICTICIO] Miembro superior"]
    item = body["results"][0]
    assert item["region"] == "upper-limb"
    assert item["provenance"]["attribution"] == "[FICTICIO] Atribución de prueba"
    assert item["files"][0]["url"] is None  # sin ANATOMY_ASSETS_BASE_URL configurado
    assert bare_client.get(f"{BASE}/assets/?region=lower-limb").json()["count"] == 0


def test_asset_region_filter_includes_subregions(bare_client, scene, editor) -> None:
    arm = approve_asset(
        make_asset(scene["approved"].provenance, title="[FICTICIO] Brazo", region_id="arm"), editor
    )

    def titles(region: str) -> list[str]:
        body = bare_client.get(f"{BASE}/assets/?region={region}").json()
        return [item["title"] for item in body["results"]]

    assert titles("upper-limb") == ["[FICTICIO] Brazo", "[FICTICIO] Miembro superior"]
    assert titles("arm") == [arm.title]
    assert titles("forearm") == []


def test_images_expose_their_texts_and_can_be_filtered_by_type(bare_client, scene, editor) -> None:
    image = make_asset(
        scene["approved"].provenance,
        title="[FICTICIO] Esquema",
        asset_type="IMAGE",
        alt_text_es="[FICTICIO] Texto alternativo",
        caption_en="[FICTITIOUS] Caption",
    )
    approve_asset(image, editor)

    body = bare_client.get(f"{BASE}/assets/?type=IMAGE").json()

    assert [item["title"] for item in body["results"]] == ["[FICTICIO] Esquema"]
    item = body["results"][0]
    assert item["type"] == "IMAGE"
    assert item["alt_text"] == {"es": "[FICTICIO] Texto alternativo", "en": ""}
    assert item["caption"] == {"es": "", "en": "[FICTITIOUS] Caption"}
    assert bare_client.get(f"{BASE}/assets/?type=MODEL_3D").json()["count"] == 1


def test_structure_assets_lists_verified_nodes_by_side(bare_client, scene) -> None:
    items = bare_client.get(f"{BASE}/structures/{scene['muscle'].pk}/assets/").json()

    assert len(items) == 1
    assert items[0]["asset"]["id"] == str(scene["approved"].pk)
    assert items[0]["nodes"] == [
        {"node": "m_left", "laterality": "LEFT"},
        {"node": "m_right", "laterality": "RIGHT"},
    ]


def test_manifest_is_only_served_for_approved_assets(bare_client, scene) -> None:
    manifest = bare_client.get(f"{BASE}/assets/{scene['approved'].pk}/manifest/").json()

    assert manifest["manifest_version"] == 1
    assert {node["node"] for node in manifest["nodes"]} == {"m_left", "m_right"}
    assert manifest["nodes"][0]["structure_code"] == scene["muscle"].code
    assert bare_client.get(f"{BASE}/assets/{scene['proposed'].pk}/manifest/").status_code == 404


def test_images_never_reach_the_3d_viewer(bare_client, scene, editor) -> None:
    image = make_asset(
        scene["approved"].provenance,
        title="[FICTICIO] Esquema mapeado",
        asset_type="IMAGE",
        alt_text_es="[FICTICIO] Texto alternativo",
    )
    approve_asset(image, editor)
    mapping = AssetStructureMapping.objects.create(
        asset=image, node_name="leyenda-1", structure=scene["muscle"]
    )
    set_mapping_status(mapping, editor, MappingStatus.VERIFIED)
    muscle = scene["muscle"].pk

    structure_assets = bare_client.get(f"{BASE}/structures/{muscle}/assets/").json()
    assert [item["asset"]["title"] for item in structure_assets] == ["[FICTICIO] Miembro superior"]
    assert bare_client.get(f"{BASE}/assets/{image.pk}/manifest/").status_code == 404

    def titles(**query) -> list[str]:
        body = bare_client.get(f"{BASE}/assets/", query).json()
        return [item["title"] for item in body["results"]]

    assert titles(structure=muscle) == ["[FICTICIO] Esquema mapeado", "[FICTICIO] Miembro superior"]
    assert titles(structure=muscle, type="IMAGE") == ["[FICTICIO] Esquema mapeado"]
