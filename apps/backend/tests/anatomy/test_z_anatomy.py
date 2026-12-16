"""Z-Anatomy (ADR 0038): selección, nombres, correspondencia, curación e importación.

Las pruebas unitarias usan objetos, una ontología y una TA2 sintéticos (conceptos FMA9100xx
inventados); las pruebas de datos comprueban los archivos reales versionados.
"""

import hashlib
import json
from io import StringIO
from pathlib import Path

import pytest
from django.core.management import CommandError, call_command

from apps.accounts.roles import RoleCode
from apps.accounts.services import assign_role, register_user
from apps.anatomy.choices import ExternalIdSystem, NameLanguage, StructureType
from apps.anatomy.fma.owl import FmaClass, Ontology
from apps.anatomy.management.commands import curate_z_anatomy as curate
from apps.anatomy.management.commands import import_z_anatomy as import_command
from apps.anatomy.models import AnatomicalCitation, AnatomicalStructure, StructureExternalId
from apps.anatomy.services.editorial import apply_transition
from apps.anatomy.services.sources import fma_sources
from apps.anatomy.zanatomy.curation import build_structures, structure_type
from apps.anatomy.zanatomy.inventory import (
    FmaNames,
    build_nodes,
    clean_name,
    exclusion,
    name_variants,
    split_name,
)
from apps.anatomy.zanatomy.source import Z_ANATOMY
from apps.anatomy.zanatomy.ta2 import Ta2Term, read_ta2
from apps.assets.choices import AssetStatus, MappingStatus
from apps.assets.models import AnatomicalAsset, ProvenanceRecord
from apps.core.editorial import EditorialAction

DATA = curate.OUTPUT

NERVOUS = "7: Nervous system & Sense organs"


def obj(name: str, *collections: str, triangles: int = 2) -> dict:
    return {"name": name, "collections": list(collections), "triangles": triangles}


def ontology() -> Ontology:
    return Ontology(
        version="5.1.0",
        classes={
            "FMA910001": FmaClass("Nerve"),
            "FMA910002": FmaClass("Test nerve", parents=("FMA910001",), synonyms=("Nerve T",)),
            "FMA910010": FmaClass("Skeletal muscle organ"),
            "FMA910011": FmaClass("Test muscle", parents=("FMA910010",)),
            "FMA910020": FmaClass("Fascia"),
            "FMA910021": FmaClass("Test fascia", parents=("FMA910020",)),
            "FMA910030": FmaClass("Distal phalanx of little finger"),
            "FMA910031": FmaClass(
                "Little finger distal phalanx", synonyms=("distal phalanx of fifth finger of hand",)
            ),
        },
    )


def terms() -> dict[str, Ta2Term]:
    return {
        "test nerve": Ta2Term("6001", "Test nerve", "Nervus testis", "Nervio de prueba"),
        "test ligament": Ta2Term(
            "6002", "Test ligament", "Ligamentum testis", "Ligamento de prueba"
        ),
        "test muscle": Ta2Term("6003", "Test muscle", "Musculus testis", ""),
    }


def test_names_side_and_cleanup() -> None:
    assert split_name("Median nerve.r") == ("Median nerve", "RIGHT")
    assert split_name("Median nerve.l") == ("Median nerve", "LEFT")
    assert split_name("Sternum") == ("Sternum", "MIDLINE")
    assert clean_name("(Accessory parotid gland)") == "Accessory parotid gland"
    assert clean_name("Orbital  gyri*") == "Orbital gyri"
    assert clean_name("Central canal'") == "Central canal"
    # Las equivalencias explícitas van primero: fijan el concepto que ya cura BodyParts3D.
    assert name_variants("Distal phalanx of fifth finger of hand")[0] == (
        "distal phalanx of little finger"
    )
    assert "latissimus dorsi" in name_variants("Latissimus dorsi muscle")
    assert name_variants("Vertebra C6")[0] == "sixth cervical vertebra"
    assert name_variants("Xiphoid process")[0] == "sternum"


def test_what_is_left_out_and_why() -> None:
    assert exclusion(obj("Brachial region.r", "9: Regions of human body")) == "outside"
    assert exclusion(obj("Thalamus.l", NERVOUS, "Central nervous system")) == "central"
    assert exclusion(obj("Precentral gyrus.l", NERVOUS, "Head")) == "central"
    assert exclusion(obj("Cochlea.r", NERVOUS, "Sense organs")) == "inner_ear"
    assert exclusion(obj("Kidney.l", "8: Visceral systems")) == "kidney"
    assert exclusion(obj("????????", "4: Muscular system")) == "name"
    assert exclusion(obj("Test muscle.r", "4: Muscular system", triangles=0)) == "empty"
    # Una arteria de la circunvolución angular no es la circunvolución (no es del SNC).
    assert exclusion(obj("Branch to angular gyrus", "5: Cardiovascular system")) is None


def test_fma_names_prefer_aliases_and_labels() -> None:
    names = FmaNames(ontology())
    assert names.find("Distal phalanx of fifth finger of hand") == "FMA910030"
    assert names.find("Nerve T") == "FMA910002"
    assert names.find("Unknown structure") is None


def test_nodes_get_structure_side_and_group() -> None:
    objects = [
        obj("Test nerve.r", NERVOUS, "Right upper limb"),
        obj("Test nerve.l", NERVOUS, "Left upper limb"),
        obj("Test muscle", "4: Muscular system", "Back"),
        obj("Test fascia.l", "4: Muscular system"),
        obj("Test ligament.r", "3: Joints"),
        obj("Unmatched thing.r", "3: Joints"),
        obj("Cochlea.r", NERVOUS, "Sense organs"),
    ]
    nodes, excluded = build_nodes(objects, ontology(), terms())
    by_node = {node.node: node for node in nodes}
    assert excluded == {"Cochlea.r": "inner_ear", "Unmatched thing.r": "unmatched"}
    nerve = by_node["Test nerve.r"]
    assert (nerve.key, nerve.laterality, nerve.group, nerve.term) == (
        "FMA910002",
        "RIGHT",
        "NERVE",
        "Test nerve",
    )
    assert nerve.regions == ("upper-limb",)
    assert by_node["Test muscle"].group == "MUSCLE"
    assert by_node["Test fascia.l"].group == "FASCIA"
    ligament = by_node["Test ligament.r"]
    # Sin concepto de FMA, la estructura es el propio nombre del objeto (no el código de TA2).
    assert (ligament.key, ligament.fma, ligament.group) == ("ZA:Test ligament", "", "LIGAMENT")


def test_the_curation_of_new_structures() -> None:
    objects = [
        obj("Test nerve.r", NERVOUS, "Right upper limb"),
        obj("Test nerve.l", NERVOUS, "Left upper limb"),
        obj("Test muscle", "4: Muscular system", "Back"),
        obj("Test ligament.r", "3: Joints"),
    ]
    nodes, _ = build_nodes(objects, ontology(), terms())
    with pytest.raises(ValueError, match="Faltan nombres en español: FMA910011"):
        build_structures(nodes, set(), ontology(), terms(), {})

    proposals = {"FMA910011": {"es": "Músculo de prueba", "synonyms_es": ["Prueba"]}}
    known = {"FMA910002": {"es": "Nervio conocido", "synonyms_es": []}}
    entries = {
        e["key"]: e
        for e in build_structures(
            nodes, {"ZA:Test ligament"}, ontology(), terms(), proposals, known
        )
    }
    assert set(entries) == {"FMA910002", "FMA910011"}
    nerve = entries["FMA910002"]
    # El nombre que el proyecto ya daba al nervio se conserva; el de TA2 queda de sinónimo.
    assert nerve["names"]["es"]["preferred"] == "Nervio conocido"
    assert nerve["names"]["es"]["synonyms"] == ["Nervio de prueba"]
    # Los términos latinos de TA2 no se usan (su reutilización está por confirmar).
    assert "la" not in nerve["names"]
    assert nerve["regions"] == ["upper-limb"]
    assert nerve["description"]["es"] == (
        "Nervio par del miembro superior. Forma parte del sistema nervioso periférico."
    )
    muscle = entries["FMA910011"]
    assert muscle["names"]["es"] == {
        "preferred": "Músculo de prueba",
        "synonyms": ["Prueba"],
        "abbreviations": [],
        "obsolete": [],
        "source": "Propuesta del proyecto",
    }
    assert muscle["description"]["es"].startswith("Músculo impar")


def test_structure_types_beyond_bodyparts3d() -> None:
    assert structure_type("NERVE", "Brachial plexus") == "PLEXUS"
    assert structure_type("LYMPHATIC", "Pretracheal nodes") == "LYMPH_NODE"
    assert structure_type("LIGAMENT", "Articular capsule of knee joint") == "MEMBRANE"
    assert structure_type("LIGAMENT", "Medial meniscus") == "CARTILAGE"
    assert structure_type("BONE", "Sinus of frontal bone") == "SPACE"
    assert structure_type("MUSCLE", "Latissimus dorsi") == "MUSCLE"


def test_ta2_is_read_from_its_quoted_lines(tmp_path) -> None:
    path = tmp_path / "TA2.csv"
    path.write_text(
        '﻿"TA2ID;English;Latin;Français;Español;Portugues;Italiano;Parsi"\n'
        '"6001;Test nerve;Nervus testis;Nerf;Nervio de prueba;Nervo;Nervo;x"\n'
        '"6002;Test nerve;Duplicado;;Otro;;;"\n',
        encoding="utf-8",
    )
    found = read_ta2(path)
    assert found == {
        "test nerve": Ta2Term("6001", "Test nerve", "Nervus testis", "Nervio de prueba")
    }


def test_the_versioned_inventory_curation_and_model_are_consistent() -> None:
    nodes_file = json.loads(curate.NODES_FILE.read_text(encoding="utf-8"))
    nodes = nodes_file["nodes"]
    structures = json.loads(curate.STRUCTURES_FILE.read_text(encoding="utf-8"))["structures"]
    model = json.loads(import_command.MODEL_FILE.read_text(encoding="utf-8"))
    assert nodes_file["source"]["commit"] == Z_ANATOMY["commit"]
    assert len(nodes) == 2583
    assert len(structures) == 997
    assert model["nodes"] == nodes
    assert [f["lod"] for f in model["files"]] == ["HIGH", "MEDIUM", "LOW"]
    assert set(nodes_file["excluded"].values()) <= set(nodes_file["exclusion_reasons"])
    # Nada de lo excluido por su licencia ni del sistema nervioso central entra en el modelo.
    names = {split_name(node["node"])[0] for node in nodes}
    assert not names & {"Cochlea", "Vestibule", "Kidney", "Renal pelvis", "Thalamus"}
    assert all("Central nervous system" not in node["system"] for node in nodes)
    _, curation, bodyparts3d = import_command.load_data()
    assert len(curation) == 997
    assert len(bodyparts3d) == 495
    proposals = [s for s in structures if s["names"]["es"]["source"] != "Z-Anatomy (TA2)"]
    assert len(proposals) == 56
    by_key = {s["key"]: s for s in structures}
    assert by_key["FMA13357"]["names"]["es"]["preferred"] == "Músculo latísimo del dorso"
    assert by_key["FMA14385"]["regions"] == ["upper-limb"]


def test_the_curation_command_checks_its_sources(tmp_path) -> None:
    with pytest.raises(CommandError, match="No existe"):
        call_command("curate_z_anatomy", export=tmp_path, z_anatomy=tmp_path, fma=tmp_path / "x")


def test_the_curation_command_writes_inventory_and_curation(tmp_path, monkeypatch) -> None:
    export = tmp_path / "export"
    export.mkdir()
    (export / "geometry.bin").write_bytes(b"\x00" * 24)
    (export / "index.json").write_text(
        json.dumps(
            {
                "objects": [
                    obj("Test nerve.r", NERVOUS, "Right upper limb"),
                    obj("Test nerve.l", NERVOUS, "Left upper limb"),
                    obj("Kidney.l", "8: Visceral systems"),
                ]
            }
        ),
        encoding="utf-8",
    )
    repo = tmp_path / "repo"
    repo.mkdir()
    (repo / "TA2.csv").write_text(
        '"6001;Test nerve;Nervus testis;Nerf;Nervio de prueba;Nervo;Nervo;x"\n', encoding="utf-8"
    )
    owl = tmp_path / "fma.owl"
    owl.write_text(
        """<?xml version="1.0"?>
<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"
     xmlns:owl="http://www.w3.org/2002/07/owl#"
     xmlns:rdfs="http://www.w3.org/2000/01/rdf-schema#">
    <owl:Class rdf:about="http://purl.org/sig/ont/fma/fma910001"><rdfs:label>Nerve</rdfs:label></owl:Class>
    <owl:Class rdf:about="http://purl.org/sig/ont/fma/fma910002">
        <rdfs:label>Test nerve</rdfs:label>
        <rdfs:subClassOf rdf:resource="http://purl.org/sig/ont/fma/fma910001"/>
    </owl:Class>
</rdf:RDF>
""",
        encoding="utf-8",
    )

    def digest(path: Path) -> str:
        return hashlib.sha256(path.read_bytes()).hexdigest()

    source = json.loads(json.dumps(Z_ANATOMY))
    source["export"]["files"] = {
        name: {"bytes": (export / name).stat().st_size, "sha256": digest(export / name)}
        for name in ("geometry.bin", "index.json")
    }
    source["files"]["TA2.csv"]["sha256"] = digest(repo / "TA2.csv")
    monkeypatch.setattr(curate, "Z_ANATOMY", source)
    monkeypatch.setitem(curate.FMA_RELEASE, "sha256", digest(owl))
    output = tmp_path / "out"
    monkeypatch.setattr(curate, "OUTPUT", output)
    monkeypatch.setattr(curate, "NODES_FILE", output / "nodes.json")
    monkeypatch.setattr(curate, "STRUCTURES_FILE", output / "structures.json")
    out = StringIO()

    call_command("curate_z_anatomy", export=export, z_anatomy=repo, fma=owl, stdout=out)

    assert "2 objetos entran (1 no)" in out.getvalue()
    written = json.loads((output / "nodes.json").read_text(encoding="utf-8"))
    assert written["excluded"] == {"Kidney.l": "kidney"}
    assert [n["laterality"] for n in written["nodes"]] == ["LEFT", "RIGHT"]
    entries = json.loads((output / "structures.json").read_text(encoding="utf-8"))["structures"]
    assert [e["names"]["es"]["preferred"] for e in entries] == ["Nervio de prueba"]

    (export / "index.json").write_text("{}", encoding="utf-8")
    with pytest.raises(CommandError, match=r"index\.json: la suma SHA-256 no coincide"):
        call_command("curate_z_anatomy", export=export, z_anatomy=repo, fma=owl)


@pytest.mark.django_db
class TestImport:
    NODES = ("Latissimus dorsi muscle.l", "Latissimus dorsi muscle.r", "Median nerve.r")

    @pytest.fixture
    def system_admin(self):
        user = register_user(
            email="sistemas.prueba@example.com",
            password="Contraseña-de-prueba-1",
            first_name="Sofía",
            last_name="Prueba",
        )
        assign_role(user, RoleCode.SYSTEM_ADMIN)
        return user

    @pytest.fixture
    def subset(self, tmp_path, monkeypatch) -> None:
        """Modelo y curación reducidos a tres nodos (dos estructuras nuevas)."""
        model = json.loads(import_command.MODEL_FILE.read_text(encoding="utf-8"))
        model["nodes"] = [node for node in model["nodes"] if node["node"] in self.NODES]
        keys = {node["key"] for node in model["nodes"]}
        curation = json.loads(import_command.CURATION_FILE.read_text(encoding="utf-8"))
        curation["structures"] = [e for e in curation["structures"] if e["key"] in keys]
        paths = {}
        for name, data in (("model", model), ("curation", curation)):
            paths[name] = Path(tmp_path / f"{name}.json")
            paths[name].write_text(json.dumps(data), encoding="utf-8")
        original = import_command.load_data
        monkeypatch.setattr(
            import_command,
            "load_data",
            lambda: original(paths["model"], paths["curation"]),
        )

    @staticmethod
    def run(**options) -> str:
        out = StringIO()
        call_command("import_z_anatomy", stdout=out, **options)
        return out.getvalue()

    def test_the_import_publishes_structures_asset_and_mapping_once(
        self, subset, editor, reviewer, system_admin
    ) -> None:
        record = ProvenanceRecord.objects.get(code="PRV-0001")
        assert record.checksum_sha256 == Z_ANATOMY["files"]["Z-Anatomy.zip"]["sha256"]

        output = self.run(editor=editor.email, verifier=reviewer.email, approver=system_admin.email)

        assert "2 estructuras nuevas publicadas (0 ya existían; 0 nervios" in output
        assert "3 nodos nuevos verificados" in output
        latissimus = AnatomicalStructure.objects.get(
            external_ids__system=ExternalIdSystem.FMA, external_ids__value="FMA13357"
        )
        card = latissimus.published.card
        assert card["names"]["es"]["preferred"] == "Músculo latísimo del dorso"
        assert latissimus.structure_type == StructureType.MUSCLE
        assert not latissimus.names.filter(language=NameLanguage.LA).exists()
        titles = {citation["source"]["title"] for citation in card["citations"]}
        assert Z_ANATOMY["title"] in titles
        asset = AnatomicalAsset.objects.get(title=import_command.ASSET_TITLE)
        assert asset.status == AssetStatus.APPROVED
        assert set(asset.mappings.values_list("status", flat=True)) == {MappingStatus.VERIFIED}
        assert asset.mappings.get(node_name="Median nerve.r").laterality == "RIGHT"

        again = self.run(editor=editor.email, verifier=reviewer.email)
        assert "0 estructuras nuevas publicadas (2 ya existían; 0 nervios" in again
        assert "0 nodos nuevos" in again

    def test_a_nerve_without_model_gets_the_curated_description(
        self, subset, editor, reviewer, system_admin
    ) -> None:
        nerve = AnatomicalStructure.objects.create(
            structure_type=StructureType.NERVE,
            description_es="Nervio del sistema nervioso periférico. BodyParts3D 4.0 no lo "
            "modela: no tiene modelo 3D.",
            description_en="Nerve of the peripheral nervous system.",
            created_by=editor,
        )
        nerve.names.create(language="es", name_type="PREFERRED", text="Nervio mediano")
        nerve.names.create(language="en", name_type="PREFERRED", text="Median nerve")
        nerve.system_links.create(system_id="peripheral-nervous", is_primary=True)
        StructureExternalId.objects.create(structure=nerve, system="FMA", value="FMA14385")
        AnatomicalCitation.objects.create(
            source=fma_sources(editor)["database"], structure=nerve, scope="Inervación"
        )
        nerve = apply_transition(nerve, EditorialAction.SUBMIT, editor)
        nerve = apply_transition(nerve, EditorialAction.VERIFY, reviewer)
        apply_transition(nerve, EditorialAction.PUBLISH, reviewer)

        output = self.run(editor=editor.email, verifier=reviewer.email, approver=system_admin.email)

        assert "1 estructuras nuevas publicadas (1 ya existían; 1 nervios con modelo 3D" in output
        nerve.refresh_from_db()
        assert "no tiene modelo 3D" not in nerve.description_es
        assert nerve.description_es.startswith("Nervio par del miembro superior.")
        assert list(nerve.region_links.values_list("region_id", flat=True)) == ["upper-limb"]

    def test_the_four_eyes_principle_is_kept(self, subset, editor, reviewer, student) -> None:
        with pytest.raises(CommandError, match="personas distintas"):
            self.run(editor=editor.email, verifier=editor.email)
        with pytest.raises(CommandError, match="no es editora anatómica"):
            self.run(editor=editor.email, verifier=student.email)

    def test_the_provenance_needs_a_system_administrator(self, subset, editor, reviewer) -> None:
        with pytest.raises(CommandError, match="debe aprobarla"):
            self.run(editor=editor.email, verifier=reviewer.email)

    def test_bodyparts3d_structures_must_exist_first(
        self, tmp_path, monkeypatch, editor, reviewer, system_admin
    ) -> None:
        model = json.loads(import_command.MODEL_FILE.read_text(encoding="utf-8"))
        model["nodes"] = [n for n in model["nodes"] if n["node"] == "Femur.l"]
        path = tmp_path / "model.json"
        path.write_text(json.dumps(model), encoding="utf-8")
        curation = tmp_path / "curation.json"
        curation.write_text(json.dumps({"structures": []}), encoding="utf-8")
        original = import_command.load_data
        monkeypatch.setattr(import_command, "load_data", lambda: original(path, curation))
        with pytest.raises(CommandError, match=r"Faltan estructuras de BodyParts3D 4\.0"):
            self.run(editor=editor.email, verifier=reviewer.email, approver=system_admin.email)

    def test_a_curation_that_does_not_match_the_model_is_rejected(self, tmp_path) -> None:
        curation = json.loads(import_command.CURATION_FILE.read_text(encoding="utf-8"))
        curation["structures"] = curation["structures"][1:]
        path = tmp_path / "curation.json"
        path.write_text(json.dumps(curation), encoding="utf-8")
        with pytest.raises(CommandError, match="El modelo y la curación no coinciden"):
            import_command.load_data(curation_file=path)
