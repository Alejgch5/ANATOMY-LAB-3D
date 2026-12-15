"""Cuerpo completo de BodyParts3D 4.0 (ADR 0037): inventario, clasificación, curación e
importación.

Las listas y la ontología de las pruebas unitarias son sintéticas (conceptos FMA9000xx
inventados); las pruebas de datos comprueban los archivos reales versionados.
"""

import json
from io import StringIO
from pathlib import Path

import pytest
from django.core.management import CommandError, call_command

from apps.accounts.roles import RoleCode
from apps.accounts.services import assign_role, register_user
from apps.anatomy.bodyparts3d.body import EXCLUDED, GROUPS, BodyInventory, laterality_of
from apps.anatomy.bodyparts3d.curation import (
    description,
    regions_of,
    structure_type,
    systems_of,
)
from apps.anatomy.bodyparts3d.lists import read_lists
from apps.anatomy.choices import AnatomicalLayer, StructureType
from apps.anatomy.fma.owl import FmaClass, Ontology
from apps.anatomy.management.commands import import_bodyparts3d_body as body_command
from apps.anatomy.management.commands.curate_bodyparts3d_body import (
    NAMES_FILE,
    NODES_FILE,
    STRUCTURES_FILE,
)
from apps.anatomy.models import AnatomicalStructure, PublishedStructure
from apps.assets.choices import AssetStatus, MappingStatus
from apps.assets.models import AnatomicalAsset
from apps.core.editorial import AcademicStatus

DATA = NODES_FILE.parent

INCLUSION = "\n".join(
    [
        "parent id\tparent name\tchild id\tchild name",
        "FMA900001\tanatomical entity\tFMA900002\tbone organ",
        "FMA900001\tanatomical entity\tFMA900010\tartery",
        "FMA900010\tartery\tFMA900011\ttest artery",
        "FMA900011\ttest artery\tFMA900012\tleft test artery",
        "FMA900010\tartery\tFMA900013\tleft colic test artery",
        "FMA900001\tanatomical entity\tFMA900020\torgan zone",
        "FMA900020\torgan zone\tFMA900021\tzone of test organ",
    ]
)
ELEMENTS = "\n".join(
    [
        "concept id\tname\telement file id",
        "FMA900001\tanatomical entity\tFJ9001",
        "FMA900010\tartery\tFJ9001",
        "FMA900011\ttest artery\tFJ9001",
        "FMA900012\tleft test artery\tFJ9001",
        "FMA900001\tanatomical entity\tFJ9002",
        "FMA900010\tartery\tFJ9002",
        "FMA900013\tleft colic test artery\tFJ9002",
        "FMA900001\tanatomical entity\tFJ9003",
        "FMA900020\torgan zone\tFJ9003",
        "FMA900021\tzone of test organ\tFJ9003",
    ]
)


def synthetic_ontology() -> Ontology:
    return Ontology(
        version="5.1.0",
        classes={
            "FMA900010": FmaClass("Artery"),
            "FMA900011": FmaClass("Test artery", parents=("FMA900010",)),
            "FMA900013": FmaClass("Left colic test artery", parents=("FMA900010",)),
            "FMA900030": FmaClass("Test muscle", parents=("FMA900031",)),
            "FMA900031": FmaClass("Skeletal muscle organ"),
            "FMA900021": FmaClass(
                "Zone of test organ", relations={"regional_part_of": ("FMA900030",)}
            ),
        },
    )


def test_the_lists_give_each_file_its_most_specific_concept() -> None:
    lists = read_lists(INCLUSION, ELEMENTS)
    assert lists.files() == ["FJ9001", "FJ9002", "FJ9003"]
    assert lists.concept_of("FJ9001") == "FMA900012"
    assert lists.ancestors("FMA900012") == {"FMA900011", "FMA900010", "FMA900001"}
    broken = read_lists(INCLUSION, ELEMENTS + "\nFMA900013\tleft colic test artery\tFJ9001")
    with pytest.raises(ValueError, match="no tiene un concepto propio único"):
        broken.concept_of("FJ9001")


def test_the_side_goes_to_the_mapping_unless_it_is_part_of_the_name() -> None:
    lists = read_lists(INCLUSION, ELEMENTS)
    nodes = {
        node.node: node
        for node in BodyInventory(
            lists, synthetic_ontology(), {"FJ9001": "Left test artery"}
        ).nodes()
    }
    lateral = nodes["FJ9001"]
    assert (lateral.generic, lateral.laterality, lateral.group) == ("FMA900011", "LEFT", "ARTERY")
    # «Left colic test artery» no tiene un padre homónimo sin el lado: es su propia estructura.
    named = nodes["FJ9002"]
    assert (named.generic, named.laterality) == ("FMA900013", "MIDLINE")
    # La zona sin linaje propio hereda el grupo del músculo del que es parte.
    assert nodes["FJ9003"].group == "MUSCLE"
    assert laterality_of("Right infraspinatus muscle") == "RIGHT"


def test_an_unclassified_concept_stops_the_inventory() -> None:
    lists = read_lists(INCLUSION, ELEMENTS)
    ontology = synthetic_ontology()
    del ontology.classes["FMA900021"]
    with pytest.raises(ValueError, match="Conceptos sin clasificar: FMA900021"):
        BodyInventory(lists, ontology, {}).nodes()


def test_the_curation_rules() -> None:
    assert structure_type("CNS", "Third ventricle") == "SPACE"
    assert structure_type("CNS", "Corpus callosum") == "TRACT"
    assert structure_type("RESPIRATORY", "Cricoid cartilage") == "CARTILAGE"
    assert structure_type("ARTERY", "Celiac artery") == "ARTERY"
    assert systems_of("MUSCLE", "Posterior crico-arytenoid") == ["muscular", "respiratory"]
    assert systems_of("MUSCLE", "Lateral rectus") == ["muscular", "sense-organs"]
    assert regions_of("DIGESTIVE", "Rectum", "") == ["pelvis"]
    assert regions_of("MUSCLE", "Brachialis", "muscle of arm | muscle of upper limb") == ["arm"]
    assert regions_of("ARTERY", "Celiac artery", "") == []
    assert description("MUSCLE", "Brachialis", "PAIRED", ["arm"], ["muscular"]) == {
        "es": "Músculo par del brazo. Forma parte del sistema muscular.",
        "en": "Paired muscle of the arm. Part of the muscular system.",
    }
    assert description("ARTERY", "Set of perforating arteries", "", [], ["cardiovascular"]) == {
        "es": "Conjunto de arterias. Forma parte del sistema cardiovascular.",
        "en": "Set of arteries. Part of the cardiovascular system.",
    }


def test_the_versioned_inventory_and_curation_are_consistent() -> None:
    nodes_file = json.loads(NODES_FILE.read_text(encoding="utf-8"))
    nodes = nodes_file["nodes"]
    assert len(nodes) == 2229
    assert nodes_file["excluded"] == EXCLUDED
    assert {node["group"] for node in nodes} <= set(GROUPS)
    skeleton = json.loads((DATA / "skeleton_model.json").read_text(encoding="utf-8"))["nodes"]
    by_node = {node["node"]: node for node in nodes}
    for node in skeleton:  # el esqueleto sale idéntico al ya importado
        same = by_node[node["node"]]
        assert (same["generic_fma"], same["laterality"], same["group"]) == (
            node["generic_fma"],
            node["laterality"],
            node["group"],
        )

    structures = json.loads(STRUCTURES_FILE.read_text(encoding="utf-8"))["structures"]
    names = json.loads(NAMES_FILE.read_text(encoding="utf-8"))["names"]
    assert len(structures) == len(names) == 897
    skeleton_keys = {
        entry["key"]
        for entry in json.loads((DATA / "skeleton_structures.json").read_text(encoding="utf-8"))[
            "structures"
        ]
    }
    assert {node["generic_fma"] for node in nodes} == skeleton_keys | {e["key"] for e in structures}
    for entry in structures:
        assert entry["type"] in StructureType.values
        assert entry["layer"] in AnatomicalLayer.values
        assert entry["names"]["es"]["preferred"] == names[entry["key"]]["es"]
        assert entry["names"]["en"]["preferred"]
        assert entry["systems"]
        assert entry["description"]["es"].endswith(".")
        assert "la" not in entry["names"]  # sin nombres latinos hasta resolver su licencia

    model = json.loads((DATA / "body_model.json").read_text(encoding="utf-8"))
    assert model["nodes"] == nodes
    assert sorted(item["lod"] for item in model["files"]) == ["HIGH", "LOW", "MEDIUM"]


def test_the_curation_command_checks_its_sources(tmp_path) -> None:
    with pytest.raises(CommandError, match=r"Falta isa_BP3D_4\.0_obj_99\.zip"):
        call_command("curate_bodyparts3d_body", source=tmp_path, fma=tmp_path / "fma.owl")
    for name in ("isa_BP3D_4.0_obj_99.zip", "isa_inclusion_relation_list.txt"):
        (tmp_path / name).write_bytes(b"no es el archivo verificado")
    (tmp_path / "isa_element_parts.txt").write_bytes(b"")
    with pytest.raises(CommandError, match="no coincide con la verificada"):
        call_command("curate_bodyparts3d_body", source=tmp_path, fma=tmp_path / "fma.owl")


@pytest.mark.django_db
class TestImport:
    NODES = ("FJ3259", "FJ3365", "FJ1846", "FJ1294")  # fémur (2), arteria celíaca, oblicuo inf.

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
        """Modelo y curación reducidos a cuatro nodos (tres estructuras)."""
        model = json.loads((DATA / "body_model.json").read_text(encoding="utf-8"))
        model["nodes"] = [node for node in model["nodes"] if node["node"] in self.NODES]
        concepts = {node["generic_fma"] for node in model["nodes"]}
        skeleton = json.loads((DATA / "skeleton_structures.json").read_text(encoding="utf-8"))
        skeleton["structures"] = [e for e in skeleton["structures"] if e["key"] in concepts]
        body = json.loads(STRUCTURES_FILE.read_text(encoding="utf-8"))
        body["structures"] = [e for e in body["structures"] if e["key"] in concepts]
        paths = {}
        for name, data in (("model", model), ("skeleton", skeleton), ("body", body)):
            paths[name] = Path(tmp_path / f"{name}.json")
            paths[name].write_text(json.dumps(data), encoding="utf-8")
        original = body_command.load_data
        monkeypatch.setattr(
            body_command,
            "load_data",
            lambda: original(paths["model"], paths["skeleton"], paths["body"]),
        )

    @staticmethod
    def run(**options) -> str:
        out = StringIO()
        call_command("import_bodyparts3d_body", stdout=out, **options)
        return out.getvalue()

    def test_the_whole_curation_matches_the_model(self) -> None:
        model, curation = body_command.load_data()
        assert len(model["nodes"]) == 2229
        assert len(curation) == 1044

    def test_the_import_publishes_structures_asset_and_mapping_once(
        self, subset, editor, reviewer, system_admin
    ) -> None:
        output = self.run(editor=editor.email, verifier=reviewer.email, approver=system_admin.email)

        assert "3 estructuras nuevas publicadas (0 ya existían), 4 nodos nuevos" in output
        celiac = AnatomicalStructure.objects.get(
            external_ids__system="FMA", external_ids__value="FMA50737"
        )
        card = celiac.published.card
        assert card["names"]["es"]["preferred"] == "Arteria celíaca"
        assert card["names"]["en"]["preferred"] == "Celiac artery"
        assert celiac.structure_type == StructureType.ARTERY
        titles = {citation["source"]["title"] for citation in card["citations"]}
        assert "Foundational Model of Anatomy (FMA)" in titles
        assert "BodyParts3D" in titles
        published = PublishedStructure.objects.filter(is_fictitious=False)
        assert set(published.values_list("academic_status", flat=True)) == {AcademicStatus.PENDING}

        asset = AnatomicalAsset.objects.get(title=body_command.ASSET_TITLE)
        assert asset.status == AssetStatus.APPROVED
        assert asset.mappings.count() == 4
        assert set(asset.mappings.values_list("status", flat=True)) == {MappingStatus.VERIFIED}
        oblique = asset.mappings.get(node_name="FJ1294")
        assert oblique.laterality == "LEFT"

        again = self.run(editor=editor.email, verifier=reviewer.email)
        assert "0 estructuras nuevas publicadas (3 ya existían), 0 nodos nuevos" in again

    def test_the_four_eyes_principle_is_kept(self, subset, editor, reviewer, student) -> None:
        with pytest.raises(CommandError, match="personas distintas"):
            self.run(editor=editor.email, verifier=editor.email)
        with pytest.raises(CommandError, match="no es editora anatómica"):
            self.run(editor=editor.email, verifier=student.email)

    def test_a_curation_that_does_not_match_the_model_is_rejected(self, tmp_path) -> None:
        body = json.loads(STRUCTURES_FILE.read_text(encoding="utf-8"))
        body["structures"] = body["structures"][1:]
        path = tmp_path / "body.json"
        path.write_text(json.dumps(body), encoding="utf-8")
        with pytest.raises(CommandError, match="El modelo y la curación no coinciden"):
            body_command.load_data(body_file=path)
