"""Human Reference Atlas (ADR 0039): GLB, Uberon, correspondencia, curación e importación.

Las pruebas unitarias usan un GLB, una ontología, Uberon y un crosswalk sintéticos (conceptos
FMA9200xx y términos UBERON:90000xx inventados); las pruebas de datos comprueban los archivos
reales versionados.
"""

import hashlib
import json
import struct
from io import StringIO
from pathlib import Path

import pytest
from django.core.management import CommandError, call_command

from apps.accounts.roles import RoleCode
from apps.accounts.services import assign_role, register_user
from apps.anatomy.choices import ExternalIdSystem, NameLanguage, StructureType
from apps.anatomy.fma.owl import FmaClass, Ontology
from apps.anatomy.hra import inventory
from apps.anatomy.hra.curation import build_structures, path_regions, structure_type
from apps.anatomy.hra.glb import GlbError, GlbNode, read_glb_nodes
from apps.anatomy.hra.inventory import (
    FmaIndex,
    base_name,
    build_nodes,
    name_candidates,
    normalize,
    read_crosswalk,
    side_tokens,
)
from apps.anatomy.hra.source import HRA
from apps.anatomy.hra.uberon import Uberon, UberonError, read_uberon
from apps.anatomy.management.commands import curate_hra as curate
from apps.anatomy.management.commands import import_hra as import_command
from apps.anatomy.models import AnatomicalStructure
from apps.anatomy.zanatomy.source import Z_ANATOMY
from apps.anatomy.zanatomy.ta2 import Ta2Term
from apps.assets.choices import AssetStatus, MappingStatus
from apps.assets.models import AnatomicalAsset, ProvenanceRecord

REPRODUCTIVE = ("VH_F", "VH_F_reproductive_system")
BRAIN = ("VH_F", "VH_F_nervous_system", "Allen_brain")


def ontology() -> Ontology:
    return Ontology(
        version="5.1.0",
        classes={
            "FMA920001": FmaClass("Organ"),
            "FMA920002": FmaClass("Test organ", parents=("FMA920001",)),
            "FMA920003": FmaClass("Left test organ", parents=("FMA920002",)),
            "FMA920004": FmaClass("Right test organ", parents=("FMA920002",)),
            "FMA920010": FmaClass("Test nucleus"),
            "FMA920011": FmaClass("Left test nucleus", parents=("FMA920010",)),
            "FMA920012": FmaClass("Right test nucleus", parents=("FMA920010",)),
            "FMA920020": FmaClass("Test ventricle"),
            "FMA920030": FmaClass("Test vein"),
            "FMA920040": FmaClass("Test ligament of uterus", synonyms=("Test uterine band",)),
            "FMA920050": FmaClass("Test tissue"),
            "FMA920060": FmaClass("Planum testale (PT)"),
            "FMA920070": FmaClass("Gyrus testis"),
            "FMA920071": FmaClass("Limen testis", synonyms=("Gyrus distinctus",)),
        },
    )


def uberon() -> Uberon:
    return Uberon(
        labels={"UBERON:9000001": "test organ", "UBERON:9000002": "uberon only structure"},
        synonyms={"UBERON:9000002": ["structure known only by uberon"]},
        fma={"UBERON:9000001": ["FMA:920002"]},
        deprecated=set(),
    )


def mesh(name: str, path: tuple[str, ...], x: tuple[float, float]) -> GlbNode:
    return GlbNode(name, path, True, ((x[0] + x[1]) / 2, 0.0, 0.0), 2, x)


def group(name: str, path: tuple[str, ...]) -> GlbNode:
    return GlbNode(name, path, False, None, 0, None)


def glb_nodes() -> list[GlbNode]:
    return [
        group("VH_F", ()),
        group("VH_F_reproductive_system", ("VH_F",)),
        mesh("VH_F_left_test_organ", REPRODUCTIVE, (0.03, 0.05)),
        mesh("VH_F_right_test_organ", REPRODUCTIVE, (-0.05, -0.03)),
        mesh("VH_F_test_uterine_band", REPRODUCTIVE, (-0.01, 0.01)),
        mesh("VH_F_uberon_only", REPRODUCTIVE, (-0.01, 0.01)),
        group("VH_F_test_tissue", REPRODUCTIVE),
        mesh("VH_F_test_tissue_upper_area", (*REPRODUCTIVE, "VH_F_test_tissue"), (-0.1, 0.1)),
        mesh("VH_F_mystery_part", REPRODUCTIVE, (-0.01, 0.01)),
        mesh("VH_F_test_vein", REPRODUCTIVE, (0.0, 0.01)),
        mesh("VH_F_lateral_enthesis_R", REPRODUCTIVE, (-0.02, -0.01)),
        group("VH_F_placenta", REPRODUCTIVE),
        mesh("VH_F_placenta_disc", (*REPRODUCTIVE, "VH_F_placenta"), (-0.1, 0.1)),
        group("VH_F_nervous_system", ("VH_F",)),
        group("Allen_brain", ("VH_F", "VH_F_nervous_system")),
        # Reflejado: el nodo «_L» está a la derecha del sujeto (X < 0) y el «_R», a la izquierda.
        mesh("Allen_test_nucleus_L", BRAIN, (-0.03, -0.01)),
        mesh("Allen_test_nucleus_R", BRAIN, (0.01, 0.03)),
        # Dos mitades que se tocan en la línea media.
        mesh("Allen_test_ventricle_L", BRAIN, (-0.005, 0.0)),
        mesh("Allen_test_ventricle_R", BRAIN, (0.0, 0.005)),
        mesh("Allen_planum_testale_L", BRAIN, (-0.04, -0.02)),
        mesh("Allen_gyrus_distinctus_L", BRAIN, (-0.04, -0.02)),
    ]


def crosswalk() -> dict[str, dict[str, str]]:
    rows = {
        "VH_F_left_test_organ": ("FMA:920003", "Left test organ"),
        "VH_F_right_test_organ": ("UBERON:9000001", "test organ"),
        "VH_F_test_uterine_band": ("UBERON:9000099", "Test uterine band"),
        "VH_F_uberon_only": ("UBERON:9000002", "uberon only structure"),
        "VH_F_test_tissue": ("FMA:920050", "Test tissue"),
        "VH_F_test_vein": ("UBERON:9000077", "wrong artery"),
        "Allen_test_nucleus_L": ("FMA:920011", "Left test nucleus"),
        "Allen_test_ventricle_L": ("FMA:920020", "Test ventricle"),
        "Allen_test_ventricle_R": ("FMA:920020", "Test ventricle"),
    }
    return {node: {"id": value, "label": label} for node, (value, label) in rows.items()}


@pytest.fixture
def synthetic_rules(monkeypatch) -> None:
    """Correcciones y rechazos propios de los datos sintéticos (los reales nombran nodos que el
    GLB sintético no tiene)."""
    monkeypatch.setattr(
        inventory,
        "CORRECTIONS",
        {"VH_F_test_vein": ("UBERON:9000077", "FMA920030", "Es una vena, no una arteria.")},
    )
    monkeypatch.setattr(inventory, "CONTEXT_OVERRIDES", {})
    monkeypatch.setattr(
        inventory, "NAME_REJECTED", {"Allen_gyrus_distinctus": "El atlas los distingue."}
    )


def test_names_sides_and_normalization() -> None:
    assert normalize("Planum polare (PP)", suffix=False) == "planum polare"
    assert normalize("Ventral posterior lateral nucleus (Ilinsky)", suffix=False) == (
        "ventral posterior lateral nucleus ilinsky"
    )
    assert normalize("Heschl's gyrus") == "heschl s gyrus"
    assert side_tokens("VH_F_renal_papilla_L_a") == "LEFT"
    assert side_tokens("VH_F_right_ovary") == "RIGHT"
    assert side_tokens("VH_F_uterus") == "MIDLINE"
    assert base_name("Allen_putamen_L") == base_name("Allen_putamen_R") == "Allen_putamen"
    assert name_candidates("VH_F_renal_papilla_L_a") == ["renal papilla"]
    assert name_candidates("VH_F_left_branch_of_portal_vein") == [
        "left branch of portal vein",
        "branch of portal vein",
    ]
    assert name_candidates("VH_F_ucinate_process1") == ["ucinate process"]


def test_fma_index_is_unique_and_prefers_exact_labels() -> None:
    index = FmaIndex(ontology())
    assert index.find("test uterine band") == "FMA920040"
    assert index.find("Planum testale") == "FMA920060"
    assert index.find("nothing like it") is None
    assert index.generic("FMA920003") == ("FMA920002", True)
    assert index.generic("FMA920002") == ("FMA920002", False)
    assert index.lateral_classes("FMA920010")
    assert not index.lateral_classes("FMA920020")


@pytest.mark.usefixtures("synthetic_rules")
def test_every_identification_rule() -> None:
    nodes, excluded, context, corrections = build_nodes(
        glb_nodes(), ontology(), uberon(), crosswalk()
    )
    by_node = {node.node: node for node in nodes}
    assert excluded == {"VH_F_lateral_enthesis_R": "landmark", "VH_F_placenta_disc": "placenta"}
    # Sin concepto, la malla queda como contexto; también la de un nombre rechazado.
    assert context == ["Allen_gyrus_distinctus_L", "VH_F_mystery_part"]
    assert corrections == [
        {
            "node": "VH_F_test_vein",
            "crosswalk": "UBERON:9000077",
            "fma": "FMA920030",
            "reason": "Es una vena, no una arteria.",
        }
    ]
    expected = {
        "VH_F_left_test_organ": ("FMA920002", "crosswalk_fma", "LEFT"),
        "VH_F_right_test_organ": ("FMA920002", "uberon_fma", "RIGHT"),
        "VH_F_test_uterine_band": ("FMA920040", "label", "MIDLINE"),
        "VH_F_uberon_only": ("UBERON:9000002", "uberon", "MIDLINE"),
        "VH_F_test_tissue_upper_area": ("FMA920050", "group", "MIDLINE"),
        "VH_F_test_vein": ("FMA920030", "correction", "MIDLINE"),
        # El nombre dice «_L», pero está a la derecha del sujeto: decide la posición.
        "Allen_test_nucleus_L": ("FMA920010", "crosswalk_fma", "RIGHT"),
        "Allen_test_nucleus_R": ("FMA920010", "name", "LEFT"),
        # Mitades de una estructura impar: una sola estructura sin lado.
        "Allen_test_ventricle_L": ("FMA920020", "crosswalk_fma", "MIDLINE"),
        "Allen_test_ventricle_R": ("FMA920020", "crosswalk_fma", "MIDLINE"),
        "Allen_planum_testale_L": ("FMA920060", "name", "RIGHT"),
    }
    assert {
        name: (node.key, node.method, node.laterality) for name, node in by_node.items()
    } == expected
    assert by_node["Allen_test_nucleus_L"].side_from_position
    assert not by_node["VH_F_left_test_organ"].side_from_position
    assert by_node["VH_F_uberon_only"].name == "Uberon only structure"
    assert by_node["Allen_test_nucleus_L"].group == "CNS"
    assert by_node["VH_F_left_test_organ"].group == "GENITAL_FEMALE"
    # El nombre rechazado no busca su sinónimo de FMA.
    assert "Allen_gyrus_distinctus_L" not in by_node


@pytest.mark.usefixtures("synthetic_rules")
def test_an_existing_lateral_structure_is_reused() -> None:
    nodes, *_ = build_nodes(
        glb_nodes(), ontology(), uberon(), crosswalk(), frozenset({"FMA920003"})
    )
    left = next(node for node in nodes if node.node == "VH_F_left_test_organ")
    assert (left.key, left.name, left.laterality) == ("FMA920003", "Left test organ", "MIDLINE")


@pytest.mark.usefixtures("synthetic_rules")
def test_a_stale_correction_stops_the_curation(monkeypatch) -> None:
    rows = crosswalk()
    rows["VH_F_test_vein"]["id"] = "UBERON:9000078"
    with pytest.raises(ValueError, match="ya no dice UBERON:9000077"):
        build_nodes(glb_nodes(), ontology(), uberon(), rows)
    rows = crosswalk()
    rows["VH_F_not_in_the_model"] = {"id": "FMA:920002", "label": "x"}
    with pytest.raises(ValueError, match="nodos que el GLB no tiene"):
        build_nodes(glb_nodes(), ontology(), uberon(), rows)


@pytest.mark.usefixtures("synthetic_rules")
def test_the_curation_of_new_structures() -> None:
    nodes, *_ = build_nodes(glb_nodes(), ontology(), uberon(), crosswalk())
    glb = {node.name: node for node in glb_nodes()}
    terms = {"test organ": Ta2Term("7001", "Test organ", "Organum testis", "Órgano de prueba")}
    with pytest.raises(ValueError, match="Faltan nombres en español"):
        build_structures(nodes, glb, set(), ontology(), uberon(), terms, {})
    keys = {node.key for node in nodes} - {"FMA920002"}
    proposals = {key: {"es": f"Propuesta {key}"} for key in keys}
    entries = {
        entry["key"]: entry
        for entry in build_structures(
            nodes, glb, {"FMA920030"}, ontology(), uberon(), terms, proposals | {"FMA920030": {}}
        )
    }
    assert "FMA920030" not in entries  # ya existe
    organ = entries["FMA920002"]
    assert organ["names"]["es"]["preferred"] == "Órgano de prueba"
    assert organ["names"]["es"]["source"] == "Z-Anatomy (TA2)"
    assert "la" not in organ["names"]
    assert (organ["group"], organ["type"], organ["layer"]) == ("GENITAL_FEMALE", "ORGAN", "ORGANS")
    assert organ["systems"] == ["female-reproductive"]
    assert organ["regions"] == ["pelvis"]
    assert organ["description"]["es"] == (
        "Estructura par de la pelvis. Forma parte del sistema reproductor femenino."
    )
    band = entries["FMA920040"]
    assert band["type"] == "LIGAMENT"
    assert band["names"]["es"]["source"] == "Propuesta del proyecto"
    # Modelada una sola vez sobre la línea media: impar.
    assert band["description"]["es"].startswith("Ligamento impar de la pelvis.")
    uberon_only = entries["UBERON:9000002"]
    assert (uberon_only["fma"], uberon_only["uberon"]) == ("", "UBERON:9000002")
    assert uberon_only["names"]["en"] == {
        "preferred": "Uberon only structure",
        "synonyms": [],
        "abbreviations": [],
        "source": "Uberon",
    }
    nucleus = entries["FMA920010"]
    assert nucleus["regions"] == ["head"]
    assert nucleus["description"]["es"].startswith("Núcleo par de la cabeza.")
    assert entries["FMA920020"]["description"]["es"].startswith("Espacio impar de la cabeza.")


def test_types_and_regions_of_the_female_body() -> None:
    assert structure_type("GENITAL_FEMALE", "Mesosalpinx") == "MEMBRANE"
    assert structure_type("GENITAL_FEMALE", "External cervical os") == "SPACE"
    assert structure_type("BREAST", "Suspensory ligament of breast") == "LIGAMENT"
    assert structure_type("BREAST", "Interlobar adipose tissue of mammary gland") == "TISSUE"
    assert structure_type("BREAST", "Lactiferous gland") == "GLAND"
    assert structure_type("DIGESTIVE", "Falciform ligament") == "LIGAMENT"
    assert structure_type("DIGESTIVE", "Sphincter of hepatopancreatic ampulla") == "MUSCLE"
    assert structure_type("INTERVERTEBRAL_DISC", "Nucleus pulposus of intervertebral disk") == (
        "TISSUE"
    )
    assert structure_type("BONE", "Lateral condyle of femur") == "ORGAN"
    assert path_regions([("VH_F", "VH_F_circulatory_system", "VH_F_blood_vasculature_of_uterus")])
    assert path_regions([("VH_F", "VH_F_lower_limb", "VH_F_knee_L")]) == ["knee"]
    assert path_regions([("VH_F", "Somewhere")]) == []


def gltf_glb(gltf: dict) -> bytes:
    """GLB con solo su bloque JSON (la curación no lee la geometría)."""
    payload = json.dumps(gltf).encode("utf-8")
    payload += b" " * (-len(payload) % 4)
    header = struct.pack("<4sII", b"glTF", 2, 12 + 8 + len(payload))
    return header + struct.pack("<II", len(payload), 0x4E4F534A) + payload


def synthetic_gltf() -> dict:
    return {
        "asset": {"version": "2.0"},
        "scene": 0,
        "scenes": [{"nodes": [0]}],
        "nodes": [
            {"name": "VH_F", "children": [1, 2]},
            {"name": "VH_F_left_test_organ", "mesh": 0, "translation": [0.04, 0.0, 0.0]},
            # Girado 180° alrededor de Y: la X local pasa a ser la -X del mundo.
            {"name": "VH_F_right_test_organ", "mesh": 0, "rotation": [0.0, 1.0, 0.0, 0.0]},
        ],
        "meshes": [{"primitives": [{"attributes": {"POSITION": 0}, "indices": 1}]}],
        "accessors": [
            {"count": 4, "type": "VEC3", "min": [0.02, 0.0, 0.0], "max": [0.04, 0.01, 0.02]},
            {"count": 6, "type": "SCALAR"},
        ],
    }


def test_the_glb_structure_is_read_with_world_transforms(tmp_path) -> None:
    path = tmp_path / "model.glb"
    path.write_bytes(gltf_glb(synthetic_gltf()))
    digest = hashlib.sha256(path.read_bytes()).hexdigest()
    nodes = {node.name: node for node in read_glb_nodes(path, digest)}
    assert nodes["VH_F"] == GlbNode("VH_F", (), False, None, 0, None)
    left = nodes["VH_F_left_test_organ"]
    assert (left.path, left.triangles) == (("VH_F",), 2)
    assert left.center == pytest.approx((0.07, 0.005, 0.01))
    assert left.x_range == pytest.approx((0.06, 0.08))
    right = nodes["VH_F_right_test_organ"]
    assert right.center == pytest.approx((-0.03, 0.005, -0.01))
    assert right.x_range == pytest.approx((-0.04, -0.02))

    with pytest.raises(GlbError, match="la suma SHA-256 no coincide"):
        read_glb_nodes(path, "0" * 64)
    gltf = synthetic_gltf()
    gltf["nodes"][2]["name"] = "VH_F_left_test_organ"
    path.write_bytes(gltf_glb(gltf))
    with pytest.raises(GlbError, match="mismo nombre"):
        read_glb_nodes(path, hashlib.sha256(path.read_bytes()).hexdigest())
    path.write_bytes(b"not a glb")
    with pytest.raises(GlbError, match="no es un GLB"):
        read_glb_nodes(path, hashlib.sha256(path.read_bytes()).hexdigest())


UBERON_NT = (
    "<http://purl.obolibrary.org/obo/UBERON_9000001> "
    '<http://www.w3.org/2000/01/rdf-schema#label> "test organ"@en .\n'
    "<http://purl.obolibrary.org/obo/UBERON_9000001> "
    '<http://www.geneontology.org/formats/oboInOwl#hasDbXref> "FMA:920002" .\n'
    "<http://purl.obolibrary.org/obo/UBERON_9000001> "
    '<http://www.geneontology.org/formats/oboInOwl#hasDbXref> "MA:0000001" .\n'
    "<http://purl.obolibrary.org/obo/UBERON_9000001> "
    '<http://www.geneontology.org/formats/oboInOwl#hasExactSynonym> "organ of \\"test\\"" .\n'
    "<http://purl.obolibrary.org/obo/UBERON_9000003> "
    "<http://www.w3.org/2002/07/owl#deprecated> "
    '"true"^^<http://www.w3.org/2001/XMLSchema#boolean> .\n'
    '_:b0 <http://www.geneontology.org/formats/oboInOwl#hasDbXref> "FMA:1" .\n'
)


def test_uberon_cross_references_labels_and_synonyms(tmp_path) -> None:
    path = tmp_path / "graph.nt"
    path.write_text(UBERON_NT, encoding="utf-8")
    found = read_uberon(path, hashlib.sha256(path.read_bytes()).hexdigest())
    assert found.labels == {"UBERON:9000001": "test organ"}
    assert found.fma == {"UBERON:9000001": ["FMA:920002"]}
    assert found.synonyms == {"UBERON:9000001": ['organ of "test"']}
    assert found.deprecated == {"UBERON:9000003"}
    with pytest.raises(UberonError, match="la suma SHA-256 no coincide"):
        read_uberon(path, "0" * 64)


def test_the_crosswalk_is_read_by_node(tmp_path) -> None:
    path = tmp_path / "crosswalk.csv"
    path.write_text(
        "﻿node_name,OntologyID,label\nVH_F_uterus,UBERON:0000995,uterus\nVH_F_x,,\n",
        encoding="utf-8",
    )
    assert read_crosswalk(path) == {
        "VH_F_uterus": {"id": "UBERON:0000995", "label": "uterus"},
        "VH_F_x": {"id": "", "label": ""},
    }


def test_the_versioned_inventory_curation_and_model_are_consistent() -> None:
    nodes_file = json.loads(curate.NODES_FILE.read_text(encoding="utf-8"))
    nodes = nodes_file["nodes"]
    structures = json.loads(curate.STRUCTURES_FILE.read_text(encoding="utf-8"))["structures"]
    model = json.loads(import_command.MODEL_FILE.read_text(encoding="utf-8"))
    assert nodes_file["source"]["files"] == HRA["files"]
    assert len(nodes) == 832
    assert len(nodes_file["context"]) == 95
    assert len(nodes_file["excluded"]) == 29
    assert set(nodes_file["excluded"].values()) == {"landmark", "placenta", "mouse"}
    assert len(nodes_file["corrections"]) == len(inventory.CORRECTIONS) == 6
    assert model["nodes"] == nodes
    assert model["context"] == [entry["node"] for entry in nodes_file["context"]]
    assert [f["lod"] for f in model["files"]] == ["HIGH", "MEDIUM", "LOW"]
    # Ni la placenta (fuera del cuerpo) ni el nódulo linfático de ratón entran en el modelo.
    names = {node["node"] for node in nodes} | set(model["context"])
    assert not {name for name in names if "placenta" in name or name.startswith("Yao_")}
    assert len(structures) == 315
    proposals = [s for s in structures if s["names"]["es"]["source"] != "Z-Anatomy (TA2)"]
    assert len(proposals) == 179
    by_key = {s["key"]: s for s in structures}
    ovary = by_key["FMA7209"]
    assert ovary["names"]["es"]["preferred"] == "Ovario"
    assert (ovary["systems"], ovary["regions"]) == (["female-reproductive"], ["pelvis"])
    assert by_key["FMA17739"]["description"]["es"] == (
        "Estructura impar de la pelvis. Forma parte del sistema reproductor femenino."
    )
    assert by_key["FMA62088"]["names"]["es"]["preferred"] == "Lóbulo de la glándula mamaria"
    by_node = {node["node"]: node for node in nodes}
    # Los lados del nombre que contradicen la posición se corrigen (ligamentos redondos).
    assert by_node["VH_F_right_round_ligament_of_uterus"]["laterality"] == "LEFT"
    assert by_node["VH_F_left_ovary"]["laterality"] == "LEFT"
    assert by_node["VH_F_left_anterior_descending_artery"]["key"] == "FMA3862"
    assert by_node["Allen_putamen_L"]["laterality"] == "RIGHT"
    _, curation, existing = import_command.load_data()
    assert len(curation) == 315
    assert len(existing) == 208


@pytest.mark.django_db
class TestImport:
    NODES = ("VH_F_left_ovary", "VH_F_right_ovary", "VH_F_body_of_uterus")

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

    @staticmethod
    def subset(tmp_path, monkeypatch, names, keep_curation=True) -> None:
        model = json.loads(import_command.MODEL_FILE.read_text(encoding="utf-8"))
        model["nodes"] = [node for node in model["nodes"] if node["node"] in names]
        keys = {node["key"] for node in model["nodes"]}
        curation = json.loads(import_command.CURATION_FILE.read_text(encoding="utf-8"))
        curation["structures"] = [
            e for e in curation["structures"] if keep_curation and e["key"] in keys
        ]
        paths = {}
        for name, data in (("model", model), ("curation", curation)):
            paths[name] = Path(tmp_path / f"{name}.json")
            paths[name].write_text(json.dumps(data), encoding="utf-8")
        original = import_command.load_data
        monkeypatch.setattr(
            import_command, "load_data", lambda: original(paths["model"], paths["curation"])
        )

    @staticmethod
    def run(**options) -> str:
        out = StringIO()
        call_command("import_hra", stdout=out, **options)
        return out.getvalue()

    def test_the_import_publishes_structures_asset_and_mapping_once(
        self, tmp_path, monkeypatch, editor, reviewer, system_admin
    ) -> None:
        self.subset(tmp_path, monkeypatch, self.NODES)
        record = ProvenanceRecord.objects.get(source_url=HRA["landing"])
        assert record.checksum_sha256 == HRA["files"]["3d-vh-f-united.glb"]["sha256"]

        output = self.run(editor=editor.email, verifier=reviewer.email, approver=system_admin.email)

        assert "2 estructuras nuevas publicadas (0 ya existían)" in output
        assert "3 nodos nuevos verificados" in output
        ovary = AnatomicalStructure.objects.get(
            external_ids__system=ExternalIdSystem.FMA, external_ids__value="FMA7209"
        )
        card = ovary.published.card
        assert card["names"]["es"]["preferred"] == "Ovario"
        assert ovary.structure_type == StructureType.ORGAN
        assert not ovary.names.filter(language=NameLanguage.LA).exists()
        titles = {citation["source"]["title"] for citation in card["citations"]}
        assert HRA["title"] in titles
        locators = {citation["locator"] for citation in card["citations"]}
        assert "3d-vh-f-united.glb · VH_F_left_ovary (y 1 más)" in locators
        spanish = ovary.names.get(language=NameLanguage.ES, name_type="PREFERRED")
        assert spanish.source.url == Z_ANATOMY["repository"]
        asset = AnatomicalAsset.objects.get(title=import_command.ASSET_TITLE)
        assert asset.status == AssetStatus.APPROVED
        assert asset.provenance.status == "APPROVED"
        assert set(asset.mappings.values_list("status", flat=True)) == {MappingStatus.VERIFIED}
        assert asset.mappings.get(node_name="VH_F_left_ovary").laterality == "LEFT"
        assert asset.mappings.get(node_name="VH_F_body_of_uterus").laterality == "MIDLINE"

        again = self.run(editor=editor.email, verifier=reviewer.email)
        assert "0 estructuras nuevas publicadas (2 ya existían)" in again
        assert "0 nodos nuevos" in again

    def test_a_structure_identified_only_by_uberon(
        self, tmp_path, monkeypatch, editor, reviewer, system_admin
    ) -> None:
        self.subset(tmp_path, monkeypatch, ("VH_F_ophthalmic_vein_L", "VH_F_ophthalmic_vein_R"))
        self.run(editor=editor.email, verifier=reviewer.email, approver=system_admin.email)
        vein = AnatomicalStructure.objects.get(
            external_ids__system=ExternalIdSystem.OTHER, external_ids__value="UBERON:0011191"
        )
        english = vein.names.get(language=NameLanguage.EN, name_type="PREFERRED")
        assert english.text == "Ophthalmic vein"
        assert english.source.title == HRA["uberon"]["title"]

    def test_the_four_eyes_principle_is_kept(
        self, tmp_path, monkeypatch, editor, reviewer, student
    ) -> None:
        self.subset(tmp_path, monkeypatch, self.NODES)
        with pytest.raises(CommandError, match="personas distintas"):
            self.run(editor=editor.email, verifier=editor.email)
        with pytest.raises(CommandError, match="no es editora anatómica"):
            self.run(editor=editor.email, verifier=student.email)

    def test_the_provenance_needs_a_system_administrator(
        self, tmp_path, monkeypatch, editor, reviewer
    ) -> None:
        self.subset(tmp_path, monkeypatch, self.NODES)
        with pytest.raises(CommandError, match="debe aprobarla"):
            self.run(editor=editor.email, verifier=reviewer.email)
        ProvenanceRecord.objects.filter(source_url=HRA["landing"]).update(checksum_sha256="0" * 64)
        with pytest.raises(CommandError, match="suma SHA-256 distinta"):
            self.run(editor=editor.email, verifier=reviewer.email)

    def test_the_reused_structures_must_exist_first(
        self, tmp_path, monkeypatch, editor, reviewer, system_admin
    ) -> None:
        self.subset(tmp_path, monkeypatch, ("VH_F_sternum",), keep_curation=False)
        with pytest.raises(CommandError, match="Faltan estructuras que el HRA reutiliza"):
            self.run(editor=editor.email, verifier=reviewer.email, approver=system_admin.email)


def test_the_curation_command_checks_its_sources(tmp_path) -> None:
    with pytest.raises(CommandError, match="No existe"):
        call_command(
            "curate_hra",
            hra=tmp_path,
            uberon=tmp_path / "x",
            fma=tmp_path / "y",
            z_anatomy=tmp_path,
        )


@pytest.mark.usefixtures("synthetic_rules")
def test_the_curation_command_writes_inventory_and_curation(tmp_path, monkeypatch) -> None:
    monkeypatch.setattr(inventory, "CORRECTIONS", {})
    folder = tmp_path / "hra"
    (folder / "assets").mkdir(parents=True)
    gltf = synthetic_gltf()
    gltf["nodes"].append({"name": "VH_F_mystery_part", "mesh": 0})
    gltf["nodes"][0]["children"].append(3)
    (folder / "assets" / "3d-vh-f-united.glb").write_bytes(gltf_glb(gltf))
    (folder / "assets" / "crosswalk.csv").write_text(
        "node_name,OntologyID,label\n"
        "VH_F_left_test_organ,FMA:920003,Left test organ\n"
        "VH_F_right_test_organ,UBERON:9000001,test organ\n",
        encoding="utf-8",
    )
    (folder / "graph.json").write_text("{}", encoding="utf-8")
    nt = tmp_path / "graph.nt"
    nt.write_text(UBERON_NT, encoding="utf-8")
    repo = tmp_path / "repo"
    repo.mkdir()
    (repo / "TA2.csv").write_text(
        '"7001;Test organ;Organum testis;Organe;Órgano de prueba;Órgão;Organo;x"\n',
        encoding="utf-8",
    )
    owl = tmp_path / "fma.owl"
    owl.write_text(
        """<?xml version="1.0"?>
<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"
     xmlns:owl="http://www.w3.org/2002/07/owl#"
     xmlns:rdfs="http://www.w3.org/2000/01/rdf-schema#">
    <owl:Class rdf:about="http://purl.org/sig/ont/fma/fma920002">
        <rdfs:label>Test organ</rdfs:label>
    </owl:Class>
    <owl:Class rdf:about="http://purl.org/sig/ont/fma/fma920003">
        <rdfs:label>Left test organ</rdfs:label>
        <rdfs:subClassOf rdf:resource="http://purl.org/sig/ont/fma/fma920002"/>
    </owl:Class>
</rdf:RDF>
""",
        encoding="utf-8",
    )

    def digest(path: Path) -> str:
        return hashlib.sha256(path.read_bytes()).hexdigest()

    source = json.loads(json.dumps(HRA))
    for name, relative in curate.FILES.items():
        source["files"][name]["sha256"] = digest(folder / relative)
    source["uberon"]["sha256"] = digest(nt)
    monkeypatch.setattr(curate, "HRA", source)
    z_source = json.loads(json.dumps(Z_ANATOMY))
    z_source["files"]["TA2.csv"]["sha256"] = digest(repo / "TA2.csv")
    monkeypatch.setattr(curate, "Z_ANATOMY", z_source)
    monkeypatch.setitem(curate.FMA_RELEASE, "sha256", digest(owl))
    output = tmp_path / "out"
    names = tmp_path / "names.json"
    names.write_text(json.dumps({"names": {}}), encoding="utf-8")
    monkeypatch.setattr(curate, "OUTPUT", output)
    monkeypatch.setattr(curate, "NODES_FILE", output / "nodes.json")
    monkeypatch.setattr(curate, "STRUCTURES_FILE", output / "structures.json")
    monkeypatch.setattr(curate, "NAMES_FILE", names)
    out = StringIO()

    call_command("curate_hra", hra=folder, uberon=nt, fma=owl, z_anatomy=repo, stdout=out)

    assert "2 mallas mapeadas, 1 de contexto y 0 excluidas" in out.getvalue()
    written = json.loads((output / "nodes.json").read_text(encoding="utf-8"))
    assert [(n["node"], n["laterality"]) for n in written["nodes"]] == [
        ("VH_F_left_test_organ", "LEFT"),
        ("VH_F_right_test_organ", "RIGHT"),
    ]
    assert written["context"] == [{"node": "VH_F_mystery_part", "group": "DIGESTIVE", "reason": ""}]
    entries = json.loads((output / "structures.json").read_text(encoding="utf-8"))["structures"]
    assert [e["names"]["es"]["preferred"] for e in entries] == ["Órgano de prueba"]

    names.write_text(json.dumps({"names": {"FMA999999": {"es": "Sobra"}}}), encoding="utf-8")
    with pytest.raises(CommandError, match="nombres que no se usan"):
        call_command("curate_hra", hra=folder, uberon=nt, fma=owl, z_anatomy=repo)
    (folder / "graph.json").write_text("[]", encoding="utf-8")
    with pytest.raises(CommandError, match=r"graph\.json: la suma SHA-256 no coincide"):
        call_command("curate_hra", hra=folder, uberon=nt, fma=owl, z_anatomy=repo)


@pytest.mark.parametrize(
    ("name", "path", "concept", "english", "group"),
    [
        (
            "VH_F_nipple_L",
            ("VH_F", "VH_F_integumentary_system", "VH_F_mammary_gland"),
            "",
            "Nipple",
            "BREAST",
        ),
        ("VH_F_skin", ("VH_F", "VH_F_integumentary_system"), "", "Skin", "SKIN"),
        (
            "VH_F_disk",
            ("VH_F", "VH_F_skeletal_system"),
            "",
            "Intervertebral disk of axis",
            "INTERVERTEBRAL_DISC",
        ),
        ("VH_F_vertebra", ("VH_F", "VH_F_skeletal_system"), "", "Fifth lumbar vertebra", "BONE"),
        ("VH_F_condyle_L", ("VH_F", "VH_F_lower_limb"), "", "Lateral condyle of femur", "BONE"),
        (
            "VH_F_meniscus_L",
            ("VH_F", "VH_F_lower_limb"),
            "",
            "Articular disk of knee joint",
            "LIGAMENT",
        ),
        ("VH_F_valve", ("VH_F", "VH_F_digestive_system"), "", "Ileocecal valve", "DIGESTIVE"),
        ("VH_F_tonsil_L", ("VH_F", "VH_F_digestive_system"), "", "Palatine tonsil", "LYMPHATIC"),
        (
            "VH_F_calyx_L",
            ("VH_F", "VH_F_urinary_system"),
            "",
            "Trigonal muscle of urinary bladder",
            "URINARY",
        ),
        (
            "VH_F_mitral",
            ("VH_F", "VH_F_circulatory_system", "VH_F_heart"),
            "",
            "Mitral valve",
            "HEART",
        ),
        ("VH_F_vein", ("VH_F", "VH_F_circulatory_system"), "", "Uterine vein", "VEIN"),
        ("VH_F_iris_L", ("VH_F", "VH_F_nervous_system", "VH_F_eyes"), "", "Iris", "SENSE"),
        (
            "VH_F_retinal_artery_L",
            ("VH_F", "VH_F_nervous_system", "VH_F_eyes"),
            "",
            "Central retinal artery",
            "ARTERY",
        ),
    ],
)
def test_groups_follow_the_hra_component_then_the_body_rules(name, path, concept, english, group):
    node = GlbNode(name, path, True, (0.0, 0.0, 0.0), 1, (0.0, 0.0))
    assert inventory.classify(ontology(), concept, english, node) == group


def test_explicit_context_equivalences_and_ambiguous_cross_references(monkeypatch) -> None:
    monkeypatch.setattr(inventory, "CORRECTIONS", {})
    monkeypatch.setattr(
        inventory,
        "CONTEXT_OVERRIDES",
        {"VH_F_left_test_organ": "Su posición contradice su nombre."},
    )
    monkeypatch.setattr(
        inventory, "EQUIVALENCES", {"UBERON:9000099": ("FMA920050", "Equivalencia de prueba.")}
    )
    nodes = [
        mesh("VH_F_left_test_organ", REPRODUCTIVE, (0.03, 0.05)),
        mesh("VH_F_band", REPRODUCTIVE, (-0.01, 0.01)),
        mesh("VH_F_double", REPRODUCTIVE, (-0.01, 0.01)),
        mesh("VH_F_unknown_fma", REPRODUCTIVE, (0.02, 0.03)),
    ]
    rows = {
        "VH_F_left_test_organ": {"id": "FMA:920003", "label": "Left test organ"},
        "VH_F_band": {"id": "UBERON:9000099", "label": "band"},
        # Dos referencias cruzadas: decide la de la misma etiqueta.
        "VH_F_double": {"id": "UBERON:9000001", "label": "Test ventricle"},
        "VH_F_unknown_fma": {"id": "FMA:999999", "label": "nothing"},
    }
    found_uberon = uberon()
    found_uberon.fma["UBERON:9000001"] = ["FMA:920020", "FMA:920030"]
    found_uberon.labels["UBERON:9000001"] = "test ventricle"
    mapped, _, context, _ = build_nodes(nodes, ontology(), found_uberon, rows)
    by_node = {node.node: node for node in mapped}
    assert context == ["VH_F_left_test_organ", "VH_F_unknown_fma"]
    assert (by_node["VH_F_band"].key, by_node["VH_F_band"].method) == ("FMA920050", "equivalence")
    assert (by_node["VH_F_double"].key, by_node["VH_F_double"].method) == (
        "FMA920020",
        "uberon_fma",
    )
    monkeypatch.setattr(inventory, "CONTEXT_OVERRIDES", {"VH_F_missing": "x"})
    with pytest.raises(ValueError, match="CONTEXT_OVERRIDES nombra un nodo"):
        build_nodes(nodes, ontology(), found_uberon, rows)


def test_a_paired_structure_modelled_once_takes_its_side_from_its_position(monkeypatch) -> None:
    monkeypatch.setattr(inventory, "CORRECTIONS", {})
    monkeypatch.setattr(inventory, "CONTEXT_OVERRIDES", {})
    nodes = [
        mesh("Allen_single_nucleus", BRAIN, (0.01, 0.02)),
        mesh("Allen_crossing_nucleus", BRAIN, (-0.01, 0.01)),
    ]
    rows = {
        "Allen_single_nucleus": {"id": "FMA:920010", "label": "Test nucleus"},
        "Allen_crossing_nucleus": {"id": "FMA:920010", "label": "Test nucleus"},
    }
    mapped, *_ = build_nodes(nodes, ontology(), uberon(), rows)
    assert [(node.node, node.laterality) for node in mapped] == [
        ("Allen_crossing_nucleus", "MIDLINE"),
        ("Allen_single_nucleus", "LEFT"),
    ]
