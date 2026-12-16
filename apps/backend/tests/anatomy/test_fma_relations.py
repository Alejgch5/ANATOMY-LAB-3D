"""Relaciones de FMA 5.1.0 (ADR 0036): lectura verificada, correspondencia e importación.

El OWL de estas pruebas es sintético (conceptos FMA9000xx inventados) y solo ejercita el
lector y las reglas; los datos reales son los de apps/anatomy/data/fma/fma_relations.json.
"""

import hashlib
import json
from collections import Counter
from io import StringIO
from pathlib import Path

import pytest
from django.core.management import CommandError, call_command

from apps.accounts.models import User
from apps.accounts.roles import RoleCode
from apps.accounts.services import assign_role, register_user
from apps.anatomy.choices import ExternalIdSystem
from apps.anatomy.fma.mapping import PROPERTIES, relations_document
from apps.anatomy.fma.owl import FmaClass, Ontology, OntologyError, concept_id, read_ontology
from apps.anatomy.fma.release import FMA_RELEASE
from apps.anatomy.management.commands import extract_fma_relations as extract_command
from apps.anatomy.management.commands.extract_fma_relations import curated_concepts
from apps.anatomy.management.commands.import_fma_relations import load_relations
from apps.anatomy.models import (
    AnatomicalStructure,
    PublishedRelationship,
    StructureExternalId,
    StructureRelationship,
)
from apps.anatomy.rules import relationship_errors
from apps.assets.choices import ProvenanceStatus
from apps.assets.models import ProvenanceRecord
from apps.core.editorial import AcademicStatus

SYNTHETIC_OWL = """<?xml version="1.0"?>
<rdf:RDF xmlns="http://purl.org/sig/ont/fma.owl#"
     xml:base="http://purl.org/sig/ont/fma.owl"
     xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"
     xmlns:owl="http://www.w3.org/2002/07/owl#"
     xmlns:rdfs="http://www.w3.org/2000/01/rdf-schema#"
     xmlns:fma="http://purl.org/sig/ont/fma/">
    <owl:Ontology rdf:about="http://purl.org/sig/ont/fma.owl">
        <owl:versionInfo>5.1.0</owl:versionInfo>
    </owl:Ontology>
    <owl:ObjectProperty rdf:about="http://purl.org/sig/ont/fma/articulates_with"/>
    <owl:Class rdf:about="http://purl.org/sig/ont/fma/fma900001">
        <rdfs:label xml:lang="en">Test bone</rdfs:label>
    </owl:Class>
    <owl:Class rdf:about="http://purl.org/sig/ont/fma/fma900002">
        <rdfs:label xml:lang="en">Right test bone</rdfs:label>
        <rdfs:subClassOf rdf:resource="http://purl.org/sig/ont/fma/fma900001"/>
        <rdfs:subClassOf>
            <owl:Restriction>
                <owl:onProperty rdf:resource="http://purl.org/sig/ont/fma/articulates_with"/>
                <owl:someValuesFrom rdf:resource="http://purl.org/sig/ont/fma/fma900004"/>
            </owl:Restriction>
        </rdfs:subClassOf>
        <rdfs:subClassOf>
            <owl:Restriction>
                <owl:onProperty rdf:resource="http://purl.org/sig/ont/fma/regional_part"/>
                <owl:someValuesFrom rdf:resource="http://purl.org/sig/ont/fma/fma900009"/>
            </owl:Restriction>
        </rdfs:subClassOf>
    </owl:Class>
    <owl:Class rdf:about="http://purl.org/sig/ont/fma/fma900003">
        <rdfs:label xml:lang="en">Other test bone</rdfs:label>
    </owl:Class>
    <owl:Class rdf:about="http://purl.org/sig/ont/fma/fma900004">
        <rdfs:label xml:lang="en">Right other test bone</rdfs:label>
        <rdfs:subClassOf rdf:resource="http://purl.org/sig/ont/fma/fma900003"/>
        <rdfs:subClassOf>
            <owl:Restriction>
                <owl:onProperty rdf:resource="http://purl.org/sig/ont/fma/articulates_with"/>
                <owl:someValuesFrom rdf:resource="http://purl.org/sig/ont/fma/fma900002"/>
            </owl:Restriction>
        </rdfs:subClassOf>
    </owl:Class>
    <owl:Class rdf:about="http://purl.org/sig/ont/fma/fma900005">
        <rdfs:label xml:lang="en">Left test bone</rdfs:label>
        <rdfs:subClassOf rdf:resource="http://purl.org/sig/ont/fma/fma900001"/>
        <rdfs:subClassOf>
            <owl:Restriction>
                <owl:onProperty rdf:resource="http://purl.org/sig/ont/fma/articulates_with"/>
                <owl:someValuesFrom rdf:resource="http://purl.org/sig/ont/fma/fma900002"/>
            </owl:Restriction>
        </rdfs:subClassOf>
    </owl:Class>
    <owl:Axiom>
        <owl:annotatedSource rdf:resource="http://purl.org/sig/ont/fma/fma900001"/>
    </owl:Axiom>
</rdf:RDF>
"""


def curated_english_names() -> dict[str, str]:
    """Nombre inglés preferido de cada concepto FMA curado (BodyParts3D y Z-Anatomy)."""
    names: dict[str, str] = {}
    for directory in extract_command.CURATION_DIRS:
        for path in sorted(directory.glob("*_structures.json")):
            for entry in json.loads(path.read_text(encoding="utf-8"))["structures"]:
                if entry.get("fma"):
                    names.setdefault(entry["fma"], entry["names"]["en"]["preferred"])
    return names


@pytest.fixture
def synthetic_owl(tmp_path) -> tuple[Path, str]:
    path = tmp_path / "fma.owl"
    path.write_text(SYNTHETIC_OWL, encoding="utf-8")
    return path, hashlib.sha256(path.read_bytes()).hexdigest()


def test_concept_ids_are_normalized() -> None:
    assert concept_id("http://purl.org/sig/ont/fma/fma13303") == "FMA13303"
    assert concept_id("http://purl.org/sig/ont/fma/articulates_with") is None
    assert concept_id("http://example.org/fma13303") is None


def test_the_reader_only_parses_the_verified_file(synthetic_owl) -> None:
    path, digest = synthetic_owl
    with pytest.raises(OntologyError, match="no coincide con la verificada"):
        read_ontology(path, "0" * 64, PROPERTIES)
    with pytest.raises(OntologyError, match="No se puede leer"):
        read_ontology(path.with_name("no-existe.owl"), digest, PROPERTIES)

    ontology = read_ontology(path, digest, PROPERTIES)

    assert ontology.version == "5.1.0"
    assert set(ontology.classes) == {
        "FMA900001",
        "FMA900002",
        "FMA900003",
        "FMA900004",
        "FMA900005",
    }
    right = ontology.classes["FMA900002"]
    assert right.label == "Right test bone"
    assert right.parents == ("FMA900001",)
    # Solo las propiedades pedidas: regional_part no se guarda.
    assert right.relations == {"articulates_with": ("FMA900004",)}
    assert ontology.label("FMA999999") == ""
    assert ontology.related("FMA999999", "articulates_with") == ()


def test_the_reader_rejects_invalid_xml(tmp_path) -> None:
    path = tmp_path / "roto.owl"
    path.write_text("<rdf:RDF", encoding="utf-8")
    digest = hashlib.sha256(path.read_bytes()).hexdigest()
    with pytest.raises(OntologyError, match="XML no válido"):
        read_ontology(path, digest, PROPERTIES)


def test_lateral_classes_map_to_the_generic_structure_and_reflexive_pairs_are_excluded(
    synthetic_owl,
) -> None:
    ontology = read_ontology(*synthetic_owl, PROPERTIES)

    document = relations_document(ontology, {"FMA900001", "FMA900003", "FMA900099"}, {"v": 1})

    assert document["source"] == {"v": 1}
    assert document["missing_in_fma"] == ["FMA900099"]
    [relation] = document["relationships"]
    assert (relation["type"], relation["source"], relation["target"]) == (
        "ARTICULATES_WITH",
        "FMA900001",
        "FMA900003",
    )
    assert [(item["subject"], item["object"]) for item in relation["evidence"]] == [
        ("FMA900002", "FMA900004"),
        ("FMA900004", "FMA900002"),
    ]
    assert relation["evidence"][0]["subject_label"] == "Right test bone"
    assert relation["modality"] == ""
    assert document["fma_structures"] == []
    [excluded] = document["excluded"]
    # «Left test bone» con «Right test bone»: reflexiva al quitar el lado.
    assert (excluded["source"], excluded["target"]) == ("FMA900001", "FMA900001")
    assert [item["subject"] for item in excluded["evidence"]] == ["FMA900005"]


def test_the_nearest_project_structure_is_used() -> None:
    ontology = Ontology(
        version="5.1.0",
        classes={
            "FMA1": FmaClass("Bone"),
            "FMA2": FmaClass("Long bone", parents=("FMA1",)),
            "FMA3": FmaClass("Right long bone", ("FMA2",), {"articulates_with": ("FMA4",)}),
            "FMA4": FmaClass("Flat bone", ("FMA1",)),
        },
    )
    document = relations_document(ontology, {"FMA1", "FMA2", "FMA4"}, {})
    assert [(r["source"], r["target"]) for r in document["relationships"]] == [("FMA2", "FMA4")]


def test_the_extract_command_writes_the_versioned_file(
    synthetic_owl, tmp_path, monkeypatch
) -> None:
    path, digest = synthetic_owl
    output = tmp_path / "salida" / "fma_relations.json"
    with pytest.raises(CommandError, match="no coincide con la verificada"):
        call_command("extract_fma_relations", source=path, output=output)

    monkeypatch.setitem(extract_command.FMA_RELEASE, "sha256", digest)
    monkeypatch.setattr(
        extract_command, "curated_types", lambda: {"FMA900001": "BONE", "FMA900003": "BONE"}
    )
    out = StringIO()
    call_command("extract_fma_relations", source=path, output=output, stdout=out)

    assert "1 relaciones entre 2 estructuras (1 ARTICULATES_WITH); 1 excluidas" in out.getvalue()
    written = json.loads(output.read_text(encoding="utf-8"))
    assert written["source"]["sha256"] == digest
    assert len(written["relationships"]) == 1

    monkeypatch.setitem(extract_command.FMA_RELEASE, "version", "4.0")
    with pytest.raises(CommandError, match=r"no la 4\.0 verificada"):
        call_command("extract_fma_relations", source=path, output=output)


def test_the_extract_command_needs_curated_structures(synthetic_owl, monkeypatch) -> None:
    monkeypatch.setattr(extract_command, "curated_types", dict)
    with pytest.raises(CommandError, match="No hay estructuras curadas"):
        call_command("extract_fma_relations", source=synthetic_owl[0])


def test_the_versioned_relations_come_from_the_verified_release() -> None:
    document = load_relations()
    types = extract_command.curated_types()
    nerves = {entry["fma"]: entry["type"] for entry in document["fma_structures"]}

    assert document["source"] == FMA_RELEASE
    assert document["missing_in_fma"] == []
    # 1043 conceptos de BodyParts3D 4.0, 692 de Z-Anatomy (ADR 0038) y 311 del Human Reference
    # Atlas (ADR 0039; sus 4 estructuras identificadas solo por Uberon no tienen concepto).
    assert document["structures"] == len(types) == len(curated_concepts()) == 2046
    assert set(nerves.values()) <= {"NERVE", "PLEXUS", "GANGLION"}
    assert not set(nerves) & set(types)
    relationships = document["relationships"]
    counts = Counter(entry["type"] for entry in relationships)
    assert counts["ARTICULATES_WITH"] == 177
    assert counts["INNERVATES"] > 200
    keys = [(entry["type"], entry["source"], entry["target"]) for entry in relationships]
    assert len(set(keys)) == len(keys)
    for entry in relationships:
        source_type = types.get(entry["source"]) or nerves[entry["source"]]
        target_type = types.get(entry["target"]) or nerves[entry["target"]]
        assert relationship_errors(entry["type"], source_type, target_type, entry["modality"]) == {}
        assert entry["source"] != entry["target"]
        if entry["type"] == "ARTICULATES_WITH":
            assert entry["source"] < entry["target"]
        assert entry["modality"] == ("VENOUS" if entry["type"] == "DRAINS_TO" else "")
        for item in entry["evidence"]:
            assert item["subject_label"]
            assert item["object_label"]
    pairs = {(entry["source"], entry["target"]) for entry in relationships}
    humerus = {pair for pair in pairs if "FMA13303" in pair and pair[0] < pair[1]}
    assert {("FMA13303", "FMA13394"), ("FMA13303", "FMA23463"), ("FMA13303", "FMA23466")} <= humerus
    # El nervio mediano (sin malla en BodyParts3D, con modelo en Z-Anatomy) inerva el oponente
    # del pulgar; los nervios que no modela ninguna fuente siguen sin modelo 3D.
    names = curated_english_names()
    opponens = next(key for key, name in names.items() if name == "Opponens pollicis")
    assert ("INNERVATES", "FMA14385", opponens) in keys
    assert types["FMA14385"] == "NERVE"
    assert "FMA14385" not in nerves
    # Las cuatro suturas entre los huesos izquierdo y derecho no caben en una estructura genérica.
    reflexive = {
        names[entry["source"]]
        for entry in document["excluded"]
        if entry["type"] == "ARTICULATES_WITH" and entry["source"] == entry["target"]
    }
    assert reflexive == {"Parietal bone", "Nasal bone", "Maxilla", "Palatine bone"}


def test_a_file_from_another_release_is_rejected(tmp_path) -> None:
    document = json.loads(extract_command.RELATIONS_FILE.read_text(encoding="utf-8"))
    document["source"]["sha256"] = "0" * 64
    path = tmp_path / "fma_relations.json"
    path.write_text(json.dumps(document), encoding="utf-8")
    with pytest.raises(CommandError, match=r"no procede de FMA 5\.1\.0 verificada"):
        load_relations(path)


@pytest.mark.django_db
class TestImport:
    @pytest.fixture
    def system_admin(self) -> User:
        user = register_user(
            email="sistemas.prueba@example.com",
            password="Contraseña-de-prueba-1",
            first_name="Sofía",
            last_name="Prueba",
        )
        assign_role(user, RoleCode.SYSTEM_ADMIN)
        return user

    @staticmethod
    def run(**options) -> str:
        out = StringIO()
        call_command("import_fma_relations", stdout=out, **options)
        return out.getvalue()

    @staticmethod
    def expected_between(concepts: set[str]) -> int:
        """Relaciones del archivo cuyos dos extremos están entre los conceptos dados."""
        document = load_relations()
        return sum(
            1
            for entry in document["relationships"]
            if entry["source"] in concepts and entry["target"] in concepts
        )

    def test_without_structures_only_the_nerves_are_created(
        self, editor, reviewer, system_admin
    ) -> None:
        document = load_relations()
        nerves = {entry["fma"] for entry in document["fma_structures"]}
        between = self.expected_between(nerves)
        omitted = len(document["relationships"]) - between

        output = self.run(editor=editor.email, verifier=reviewer.email, approver=system_admin.email)

        assert f"{len(nerves)} nervios sin modelo 3D nuevos" in output
        assert (
            f"{between} relaciones nuevas publicadas (0 ya existían; {omitted} omitidas" in output
        )
        assert "0 rechazadas" in output
        assert StructureRelationship.objects.count() == between
        # Un nervio que no modela ninguna fuente (el nervio mediano ya lo modela Z-Anatomy).
        phrenic = AnatomicalStructure.objects.get(
            external_ids__system=ExternalIdSystem.FMA, external_ids__value="FMA6191"
        )
        card = phrenic.published.card
        assert card["names"]["es"]["preferred"] == "Nervio frénico"
        assert card["names"]["en"]["preferred"] == "Phrenic nerve"
        assert phrenic.structure_type == "NERVE"
        assert "no tiene modelo 3D" in card["description"]["es"]

    def test_the_provenance_must_be_approved_by_a_system_administrator(
        self, editor, reviewer
    ) -> None:
        with pytest.raises(CommandError, match="un administrador del sistema debe aprobarla"):
            self.run(editor=editor.email, verifier=reviewer.email)
        with pytest.raises(CommandError, match="solo un administrador del sistema"):
            self.run(editor=editor.email, verifier=reviewer.email, approver=editor.email)
        record = ProvenanceRecord.objects.get(code="PRV-0005")
        assert record.status == ProvenanceStatus.EVALUATING
        assert record.approval_errors() == []

        ProvenanceRecord.objects.filter(code="PRV-0005").update(checksum_sha256="0" * 64)
        with pytest.raises(CommandError, match="suma SHA-256 distinta"):
            self.run(editor=editor.email, verifier=reviewer.email)
        ProvenanceRecord.objects.filter(code="PRV-0005").delete()
        with pytest.raises(CommandError, match="Falta la ficha de procedencia de FMA"):
            self.run(editor=editor.email, verifier=reviewer.email)

    def test_the_four_eyes_principle_is_kept(self, editor, reviewer, student) -> None:
        with pytest.raises(CommandError, match="personas distintas"):
            self.run(editor=editor.email, verifier=editor.email)
        with pytest.raises(CommandError, match="no es editora anatómica"):
            self.run(editor=editor.email, verifier=student.email)
        with pytest.raises(CommandError, match="ninguna cuenta activa"):
            self.run(editor="nadie@example.com", verifier=reviewer.email)

    def test_the_skeleton_articulations_are_published_once(
        self, editor, reviewer, system_admin, api_client
    ) -> None:
        call_command(
            "import_bodyparts3d_skeleton",
            editor=editor.email,
            verifier=reviewer.email,
            approver=system_admin.email,
            stdout=StringIO(),
        )

        output = self.run(editor=editor.email, verifier=reviewer.email, approver=system_admin.email)

        skeleton = set(
            StructureExternalId.objects.filter(system=ExternalIdSystem.FMA).values_list(
                "value", flat=True
            )
        )
        nerves = {entry["fma"] for entry in load_relations()["fma_structures"]}
        expected = self.expected_between(skeleton | nerves)
        assert f"{expected} relaciones nuevas publicadas (0 ya existían;" in output
        assert "0 rechazadas" in output
        provenance = ProvenanceRecord.objects.get(code="PRV-0005")
        assert (provenance.status, provenance.approved_by) == (
            ProvenanceStatus.APPROVED,
            system_admin,
        )
        published = PublishedRelationship.objects.all()
        assert published.count() == expected
        assert set(published.values_list("academic_status", flat=True)) == {AcademicStatus.PENDING}
        relationship = StructureRelationship.objects.first()
        assert (relationship.submitted_by, relationship.verified_by) == (editor, reviewer)
        assert relationship.citations.count() == 2
        database = relationship.citations.get(source__url=FMA_RELEASE["url"])
        assert database.locator.startswith("FMA 5.1.0 · ")
        assert "articulates_with" in database.note
        assert relationship.citations.get(source__doi="10.1016/j.jbi.2003.11.007")

        humerus = AnatomicalStructure.objects.get(
            external_ids__system=ExternalIdSystem.FMA, external_ids__value="FMA13303"
        )
        response = api_client.get(f"/api/v1/anatomy/structures/{humerus.pk}/relations/")
        assert response.status_code == 200
        items = response.json()["results"]
        related = sorted(
            item["related_structure"]["name"]["es"]
            for item in items
            if item["type"] == "ARTICULATES_WITH"
        )
        assert related == ["Escápula", "Radio", "Ulna"]
        assert {item["direction"] for item in items} == {"symmetric"}

        again = self.run(editor=editor.email, verifier=reviewer.email)
        assert f"0 relaciones nuevas publicadas ({expected} ya existían;" in again
        assert StructureRelationship.objects.count() == expected


def directional_ontology() -> Ontology:
    """Ontología sintética para las reglas dirigidas (conceptos FMA9100xx inventados)."""
    return Ontology(
        version="5.1.0",
        classes={
            # Hueso con una parte; músculo con origen en la parte e inserción directa.
            "FMA910001": FmaClass("Test bone"),
            "FMA910002": FmaClass(
                "Tubercle of test bone", relations={"regional_part_of": ("FMA910001",)}
            ),
            "FMA910003": FmaClass(
                "Test muscle",
                relations={
                    "has_origin": ("FMA910002",),
                    "has_insertion": ("FMA910001",),
                    "nerve_supply": ("FMA910020",),
                    "arterial_supply": ("FMA910031",),
                    "attaches_to": ("FMA910003",),
                },
            ),
            # Nervio: rama → segmento periférico → nervio con lado → nervio genérico.
            "FMA910010": FmaClass("Test nerve"),
            "FMA910011": FmaClass("Right test nerve", parents=("FMA910010",)),
            "FMA910012": FmaClass(
                "Peripheral segment of right test nerve",
                relations={"regional_part_of": ("FMA910011",)},
            ),
            "FMA910020": FmaClass(
                "Test muscle branch of right test nerve", relations={"branch_of": ("FMA910012",)}
            ),
            # Arteria: la rama que irriga no es una estructura; su tronco, sí.
            "FMA910030": FmaClass("Test artery"),
            "FMA910031": FmaClass(
                "Muscular branch of test artery", relations={"branch_of": ("FMA910030",)}
            ),
            # Vena tributaria de una vena que no es estructura: no se sube por las tributarias.
            "FMA910040": FmaClass("Test vein", relations={"tributary_of": ("FMA910041",)}),
            "FMA910041": FmaClass("Unmodelled vein"),
        },
    )


def test_directional_relations_follow_the_documented_rules() -> None:
    ontology = directional_ontology()
    structures = {"FMA910001", "FMA910003", "FMA910030", "FMA910040"}

    document = relations_document(ontology, structures, {})

    keys = {(r["type"], r["source"], r["target"]) for r in document["relationships"]}
    assert ("ORIGINATES_FROM", "FMA910003", "FMA910001") in keys  # por la parte del hueso
    assert ("INSERTS_INTO", "FMA910003", "FMA910001") in keys
    assert ("SUPPLIES", "FMA910030", "FMA910003") in keys  # por la rama hasta la arteria
    assert ("INNERVATES", "FMA910010", "FMA910003") in keys  # hasta el nervio con nombre
    assert not any(key[0] == "DRAINS_TO" for key in keys)  # tributarias: solo directas
    [nerve] = document["fma_structures"]
    assert nerve == {"fma": "FMA910010", "label": "Test nerve", "paired": True}
    origin = next(r for r in document["relationships"] if r["type"] == "ORIGINATES_FROM")
    assert [step["fma"] for step in origin["evidence"][0]["via"]] == ["FMA910002", "FMA910001"]
    innervation = next(r for r in document["relationships"] if r["type"] == "INNERVATES")
    assert [step["label"] for step in innervation["evidence"][0]["via"]] == [
        "Test muscle branch of right test nerve",
        "Peripheral segment of right test nerve",
        "Right test nerve",
        "Test nerve",
    ]
    # La unión consigo mismo es reflexiva y se excluye con su motivo.
    [excluded] = document["excluded"]
    assert (excluded["type"], excluded["source"], excluded["target"]) == (
        "ATTACHED_TO",
        "FMA910003",
        "FMA910003",
    )


def test_relations_that_the_project_rules_reject_are_excluded() -> None:
    ontology = directional_ontology()

    def reject_supplies(type_code: str, source: str, target: str) -> str:
        return "Tipos incompatibles." if type_code == "SUPPLIES" else ""

    document = relations_document(
        ontology, {"FMA910001", "FMA910003", "FMA910030"}, {}, reject_supplies
    )

    assert not any(r["type"] == "SUPPLIES" for r in document["relationships"])
    assert any(
        e["type"] == "SUPPLIES" and e["reason"] == "Tipos incompatibles."
        for e in document["excluded"]
    )


def test_the_nerve_types_follow_their_labels() -> None:
    assert extract_command.nerve_type("Celiac nerve plexus") == "PLEXUS"
    assert extract_command.nerve_type("Ciliary ganglion") == "GANGLION"
    assert extract_command.nerve_type("Median nerve") == "NERVE"
    check = extract_command.type_checker({"FMA1": "MUSCLE"}, directional_ontology())
    assert check("INNERVATES", "FMA1", "FMA1")  # un músculo no inerva
    assert check("INNERVATES", "FMA910010", "FMA1") == ""  # el nervio, por su etiqueta
