"""Procedencia, aprobación de activos, verificación de nodos y manifiesto."""

import re

import pytest
from django.test import override_settings

from apps.assets.choices import (
    AssetStatus,
    AssetType,
    Laterality,
    MappingStatus,
    ProvenanceStatus,
    TriState,
)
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


def test_the_register_is_seeded_and_nothing_is_approved() -> None:
    records = list(ProvenanceRecord.objects.values_list("code", "material", "status"))

    # Las cuatro fuentes de la Fase 1, FMA (ADR 0036) y el Human Reference Atlas (ADR 0039):
    # nada aprobado de antemano.
    assert [code for code, _, _ in records[:4]] == [f"PRV-000{n}" for n in range(1, 5)]
    assert [material for _, material, _ in records[4:]] == [
        "Foundational Model of Anatomy (FMA)",
        "Human Reference Atlas: 3D Reference Organ Set for United, Female (v1.10)",
    ]
    assert {status for _, _, status in records} == {ProvenanceStatus.EVALUATING}
    # La secuencia no se deshace entre pruebas: solo se comprueba que sigue a las semillas.
    code = make_provenance().code
    assert re.fullmatch(r"PRV-\d{4}", code)
    assert code > records[-1][0]


def test_only_system_admins_approve_and_every_step_is_required(editor, superuser) -> None:
    with pytest.raises(AssetError):
        approve_provenance(make_provenance(), editor)

    incomplete = ProvenanceRecord.objects.get(code="PRV-0003")  # terminología: pendiente
    with pytest.raises(AssetError) as excinfo:
        approve_provenance(incomplete, superuser)
    assert len(excinfo.value.messages) >= 5

    # Las modificaciones y los permisos de redistribución son obligatorios (decisión del
    # responsable del 9 de diciembre de 2026).
    with pytest.raises(AssetError) as excinfo:
        approve_provenance(
            make_provenance(modifications=" ", redistribution=TriState.UNKNOWN), superuser
        )
    assert len(excinfo.value.messages) == 2

    record = approve_provenance(make_provenance(), superuser, note="Prueba.")
    assert record.status == ProvenanceStatus.APPROVED
    assert record.approved_by == superuser


def test_z_anatomy_is_verified_but_only_a_system_administrator_approves_it() -> None:
    # Verificación del 15-12-2026 (migración 0009, ADR 0038): la revisión anterior a 2027, con lo
    # excluido y lo que su licencia de referencia exige; sigue en evaluación.
    z_anatomy = ProvenanceRecord.objects.get(code="PRV-0001")
    assert z_anatomy.status == ProvenanceStatus.EVALUATING
    assert (z_anatomy.license_name, z_anatomy.license_version) == ("CC BY-SA", "4.0")
    assert "CC BY-NC-SA 4.0" in z_anatomy.restrictions
    assert "EXCLUIDOS" in z_anatomy.restrictions
    assert "código de la aplicación" in z_anatomy.restrictions
    assert (z_anatomy.commercial_use, z_anatomy.share_alike, z_anatomy.redistribution) == (
        TriState.YES,
        TriState.YES,
        TriState.YES,
    )
    assert z_anatomy.checksum_sha256.startswith("e0296885")
    assert z_anatomy.approval_errors() == []


def test_the_human_reference_atlas_is_verified_but_only_a_system_administrator_approves_it() -> (
    None
):
    # Verificación del 16-12-2026 (migración 0010, ADR 0039): CC BY 4.0, con los componentes de
    # otro origen y lo que no se usa; sigue en evaluación.
    hra = ProvenanceRecord.objects.get(
        source_url="https://lod.humanatlas.io/ref-organ/united-female/v1.10"
    )
    assert hra.code == "PRV-0006"
    assert hra.status == ProvenanceStatus.EVALUATING
    assert hra.license_label == "CC BY 4.0"
    assert (hra.commercial_use, hra.share_alike, hra.redistribution) == (
        TriState.YES,
        TriState.NO,
        TriState.YES,
    )
    assert "NO SE USAN" in hra.restrictions
    assert "datos de ratón" in hra.restrictions
    assert hra.checksum_sha256.startswith("95f0c3d2")
    assert "10.48539/HBM637.DWBM.744" in hra.attribution_text
    assert hra.approval_errors() == []


def test_bodyparts3d_is_verified_but_only_a_system_administrator_approves_it() -> None:
    # Verificación del 13-12-2026 (migración 0006): completa, pero sigue en evaluación.
    bodyparts = ProvenanceRecord.objects.get(code="PRV-0002")
    assert bodyparts.status == ProvenanceStatus.EVALUATING
    assert bodyparts.license_label == "CC BY 4.0"
    assert (bodyparts.commercial_use, bodyparts.share_alike, bodyparts.redistribution) == (
        TriState.YES,
        TriState.NO,
        TriState.YES,
    )
    assert bodyparts.checksum_sha256.startswith("ac7d9ab0")
    assert bodyparts.approval_errors() == []


def test_openstax_is_recorded_as_non_commercial_and_closed_to_ai() -> None:
    # Verificación del 14-12-2026 (migración 0006): la licencia ya no es CC BY 4.0.
    openstax = ProvenanceRecord.objects.get(code="PRV-0004")
    assert openstax.status == ProvenanceStatus.EVALUATING
    assert openstax.license_label == "CC BY-NC-SA 4.0"
    assert openstax.commercial_use == TriState.NO
    assert "large language models" in openstax.restrictions
    assert "NO USAR" in openstax.notes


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

    # La web y las apps envían los archivos a cada dispositivo: deben poder redistribuirse.
    closed = approve_provenance(make_provenance(redistribution=TriState.NO), superuser)
    with pytest.raises(AssetError) as excinfo:
        approve_asset(make_asset(closed, title="Sin redistribución"), editor)
    assert "redistribución" in excinfo.value.messages[0]

    approved = approve_provenance(make_provenance(), superuser)
    with pytest.raises(AssetError) as excinfo:
        approve_asset(make_asset(approved, title="Sin archivos", with_file=False), editor)
    assert "archivo" in excinfo.value.messages[0]

    asset = approve_asset(make_asset(approved), editor)
    assert asset.status == AssetStatus.APPROVED


def test_images_need_alternative_text_to_be_approved(editor, superuser) -> None:
    approved = approve_provenance(make_provenance(), superuser)
    image = make_asset(approved, title="[FICTICIO] Esquema", asset_type=AssetType.IMAGE)

    with pytest.raises(AssetError) as excinfo:
        approve_asset(image, editor)
    assert excinfo.value.messages == ["Escribe el texto alternativo de la imagen (español)."]

    image.alt_text_es = "[FICTICIO] Esquema del brazo"
    image.save()
    assert approve_asset(image, editor).status == AssetStatus.APPROVED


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
