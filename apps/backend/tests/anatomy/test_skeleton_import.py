"""Importación del esqueleto real de BodyParts3D 4.0 (import_bodyparts3d_skeleton).

Es contenido REAL (no ficticio): las pruebas comprueban que se publica por el flujo de cuatro
ojos, con su procedencia aprobada y su revisión académica pendiente.
"""

from collections import Counter
from io import StringIO

import pytest
from django.core.management import CommandError, call_command

from apps.accounts.models import User
from apps.accounts.roles import RoleCode
from apps.accounts.services import assign_role, register_user
from apps.anatomy.choices import ExternalIdSystem, NameLanguage, NameType
from apps.anatomy.management.commands.import_bodyparts3d_skeleton import (
    ASSET_TITLE,
    load_data,
)
from apps.anatomy.models import AnatomicalStructure, PublishedStructure, StructureExternalId
from apps.assets.choices import AssetStatus, MappingStatus, ProvenanceStatus
from apps.assets.models import AnatomicalAsset, ProvenanceRecord
from apps.core.editorial import AcademicStatus

pytestmark = pytest.mark.django_db


@pytest.fixture
def system_admin(db) -> User:
    user = register_user(
        email="sistemas.prueba@example.com",
        password="Contraseña-de-prueba-1",
        first_name="Sofía",
        last_name="Prueba",
    )
    assign_role(user, RoleCode.SYSTEM_ADMIN)
    return user


def run(**options) -> str:
    out = StringIO()
    call_command("import_bodyparts3d_skeleton", stdout=out, **options)
    return out.getvalue()


def test_the_curated_data_covers_every_concept_of_the_model() -> None:
    model, curation = load_data()

    assert len(curation) == 147
    assert len(model["nodes"]) == 242
    fma = [entry["fma"] for entry in curation if entry["fma"]]
    assert len(fma) == len(set(fma)) == 146  # el disco T12-L1 no tiene concepto FMA propio
    types = Counter(entry["type"] for entry in curation)
    assert types == {"BONE": 117, "CARTILAGE": 30}
    for entry in curation:
        names = entry["names"]
        assert names["es"]["preferred"]
        assert names["en"]["preferred"]
        assert entry["systems"]
        assert entry["regions"]
        assert entry["description"]["es"]
        assert entry["description"]["en"]
        assert (entry["bone_shape"] is not None) == (entry["type"] == "BONE")
        assert "la" not in names  # sin nombres latinos hasta resolver su licencia


def test_the_import_publishes_the_real_skeleton_once(editor, reviewer, system_admin) -> None:
    output = run(editor=editor.email, verifier=reviewer.email, approver=system_admin.email)

    assert "147 estructuras nuevas publicadas" in output
    assert "242 nodos nuevos verificados" in output
    provenance = ProvenanceRecord.objects.get(code="PRV-0002")
    assert provenance.status == ProvenanceStatus.APPROVED
    assert provenance.approved_by == system_admin

    published = PublishedStructure.objects.filter(is_fictitious=False)
    assert published.count() == 147
    assert set(published.values_list("academic_status", flat=True)) == {AcademicStatus.PENDING}
    femur = AnatomicalStructure.objects.get(
        external_ids__system=ExternalIdSystem.FMA, external_ids__value="FMA9611"
    )
    assert (femur.submitted_by, femur.verified_by, femur.published_by) == (
        editor,
        reviewer,
        reviewer,
    )
    card = femur.published.card
    assert card["names"]["es"]["preferred"] == "Fémur"
    assert card["names"]["en"]["preferred"] == "Femur"
    assert card["details"] == {"kind": "bone", "bone_shape": "LONG"}
    assert [region["code"] for region in card["regions"]] == ["thigh"]
    assert {citation["source"]["title"] for citation in card["citations"]} == {
        "BodyParts3D",
        "BodyParts3D: 3D structure database for anatomical concepts",
    }
    english = femur.names.get(language=NameLanguage.EN, name_type=NameType.PREFERRED)
    assert english.source.title == "BodyParts3D"
    assert english.source_locator == "Concepto FMA9611 («femur»)"
    disc = StructureExternalId.objects.get(system=ExternalIdSystem.OTHER).structure
    assert disc.names.get(language=NameLanguage.ES, name_type=NameType.PREFERRED).text == (
        "Disco intervertebral T12-L1"
    )

    asset = AnatomicalAsset.objects.get(title=ASSET_TITLE)
    assert asset.status == AssetStatus.APPROVED
    assert asset.is_fictitious is False
    assert sorted(asset.files.values_list("lod", flat=True)) == ["HIGH", "LOW", "MEDIUM"]
    assert asset.mappings.count() == 242
    assert set(asset.mappings.values_list("status", flat=True)) == {MappingStatus.VERIFIED}
    sternum = asset.mappings.filter(structure__names__text="Esternón")
    assert sorted(sternum.values_list("node_name", flat=True)) == ["FJ3153", "FJ3178", "FJ3290"]
    femurs = asset.mappings.filter(structure=femur).values_list("node_name", "laterality")
    assert sorted(femurs) == [("FJ3259", "LEFT"), ("FJ3365", "RIGHT")]

    again = run(editor=editor.email, verifier=reviewer.email)
    assert "0 estructuras nuevas publicadas (147 ya existían), 0 nodos nuevos" in again
    assert AnatomicalStructure.objects.filter(is_fictitious=False).count() == 147


def test_the_import_keeps_the_four_eyes_principle(editor, reviewer, student) -> None:
    with pytest.raises(CommandError, match="personas distintas"):
        run(editor=editor.email, verifier=editor.email)
    with pytest.raises(CommandError, match="no es editora anatómica"):
        run(editor=editor.email, verifier=student.email)
    with pytest.raises(CommandError, match="ninguna cuenta activa"):
        run(editor="nadie@example.com", verifier=reviewer.email)
    assert not AnatomicalStructure.objects.filter(is_fictitious=False).exists()


def test_the_provenance_must_be_approved_by_a_system_administrator(editor, reviewer) -> None:
    with pytest.raises(CommandError, match="un administrador del sistema debe aprobarla"):
        run(editor=editor.email, verifier=reviewer.email)
    with pytest.raises(CommandError, match="solo un administrador del sistema"):
        run(editor=editor.email, verifier=reviewer.email, approver=editor.email)

    ProvenanceRecord.objects.filter(code="PRV-0002").update(checksum_sha256="0" * 64)
    with pytest.raises(CommandError, match="suma SHA-256 distinta"):
        run(editor=editor.email, verifier=reviewer.email)
    assert not AnatomicalAsset.objects.filter(title=ASSET_TITLE).exists()
