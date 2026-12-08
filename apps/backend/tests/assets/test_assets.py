"""Procedencia, aprobación de activos, verificación de nodos y manifiesto."""

import re

import pytest
from django.test import override_settings

from apps.assets.choices import AssetStatus, Laterality, MappingStatus, ProvenanceStatus, TriState
from apps.assets.models import AssetStructureMapping, ProvenanceRecord
from apps.assets.services import (
    AssetError,
    approve_asset,
    approve_provenance,
    build_manifest,
    reject_provenance,
    retire_asset,
    set_mapping_status,
    withdraw_provenance,
)
from tests.anatomy.factories import make_structure, publish

from .factories import make_asset, make_provenance

pytestmark = pytest.mark.django_db


def test_the_phase_one_register_is_seeded_and_nothing_is_approved() -> None:
    codes = list(ProvenanceRecord.objects.values_list("code", "status"))

    assert codes == [(f"PRV-000{n}", ProvenanceStatus.EVALUATING) for n in range(1, 5)]
    # La secuencia no se deshace entre pruebas: solo se comprueba que sigue a las semillas.
    code = make_provenance().code
    assert re.fullmatch(r"PRV-\d{4}", code)
    assert code > "PRV-0004"


def test_only_system_admins_approve_and_every_step_is_required(editor, superuser) -> None:
    with pytest.raises(AssetError):
        approve_provenance(make_provenance(), editor)

    incomplete = ProvenanceRecord.objects.get(code="PRV-0003")  # terminología: pendiente
    with pytest.raises(AssetError) as excinfo:
        approve_provenance(incomplete, superuser)
    assert len(excinfo.value.messages) >= 5

    record = approve_provenance(make_provenance(), superuser, note="Prueba.")
    assert record.status == ProvenanceStatus.APPROVED
    assert record.approved_by == superuser


def test_rejection_needs_a_reason(superuser) -> None:
    record = make_provenance()

    with pytest.raises(AssetError):
        reject_provenance(record, superuser, reason=" ")
    assert reject_provenance(record, superuser, reason="Licencia NC.").status == "REJECTED"


def test_assets_need_approved_commercial_provenance_and_files(editor, superuser) -> None:
    pending = make_asset(make_provenance())
    with pytest.raises(AssetError) as excinfo:
        approve_asset(pending, editor)
    assert "Primero debe aprobarse" in excinfo.value.messages[0]

    non_commercial = approve_provenance(make_provenance(commercial_use=TriState.NO), superuser)
    with pytest.raises(AssetError) as excinfo:
        approve_asset(make_asset(non_commercial, title="NC"), editor)
    assert "uso comercial" in excinfo.value.messages[0]

    approved = approve_provenance(make_provenance(), superuser)
    with pytest.raises(AssetError) as excinfo:
        approve_asset(make_asset(approved, title="Sin archivos", with_file=False), editor)
    assert "archivo" in excinfo.value.messages[0]

    asset = approve_asset(make_asset(approved), editor)
    assert asset.status == AssetStatus.APPROVED


def test_withdrawing_provenance_retires_its_assets(editor, superuser) -> None:
    provenance = approve_provenance(make_provenance(), superuser)
    asset = approve_asset(make_asset(provenance), editor)

    withdraw_provenance(provenance, superuser, reason="Licencia revocada.")

    asset.refresh_from_db()
    assert asset.status == AssetStatus.RETIRED


@override_settings(ANATOMY_ALLOW_FICTITIOUS_CONTENT=False)
def test_fictitious_material_is_never_approved_in_production(superuser) -> None:
    with pytest.raises(AssetError) as excinfo:
        approve_provenance(make_provenance(), superuser)
    assert "datos ficticios" in excinfo.value.messages[0]


def test_retired_assets_cannot_have_their_mappings_reviewed(editor, superuser) -> None:
    asset = approve_asset(make_asset(approve_provenance(make_provenance(), superuser)), editor)
    mapping = AssetStructureMapping.objects.create(
        asset=asset, node_name="nodo_a", structure=make_structure()
    )
    retire_asset(asset, editor, reason="Sustituido.")

    with pytest.raises(AssetError):
        set_mapping_status(mapping, editor, MappingStatus.VERIFIED)


@override_settings(ANATOMY_ASSETS_BASE_URL="https://cdn.example.com/assets/")
def test_manifest_lists_only_verified_nodes_of_published_structures(
    editor, reviewer, superuser
) -> None:
    asset = approve_asset(make_asset(approve_provenance(make_provenance(), superuser)), editor)
    published = publish(make_structure("Músculo M"), editor, reviewer)
    draft = make_structure("Músculo borrador")
    left = AssetStructureMapping.objects.create(
        asset=asset, node_name="muscle_m_left", structure=published, laterality=Laterality.LEFT
    )
    AssetStructureMapping.objects.create(  # pendiente: no aparece
        asset=asset, node_name="muscle_m_right", structure=published, laterality=Laterality.RIGHT
    )
    draft_mapping = AssetStructureMapping.objects.create(
        asset=asset, node_name="draft_node", structure=draft
    )
    set_mapping_status(left, editor, MappingStatus.VERIFIED)
    set_mapping_status(draft_mapping, editor, MappingStatus.VERIFIED)

    manifest = build_manifest(asset)

    assert [node["node"] for node in manifest["nodes"]] == ["muscle_m_left"]
    node = manifest["nodes"][0]
    assert node["structure_code"] == published.code
    assert node["laterality"] == "LEFT"
    assert node["name"]["es"] == "[FICTICIO] Músculo M"
    assert node["systems"] == ["muscular"]
    assert manifest["asset"]["files"][0]["url"] == (
        "https://cdn.example.com/assets/ficticio/upper-limb/v1/muscles-high.glb"
    )
    assert manifest["provenance"]["attribution"] == "[FICTICIO] Atribución de prueba"
