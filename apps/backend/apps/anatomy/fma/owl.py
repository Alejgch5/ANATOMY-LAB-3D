"""Lectura en flujo del OWL de FMA (RDF/XML de unos 200 MB).

Solo se guarda lo que usa el proyecto: la etiqueta, los sinónimos en inglés (``fma:synonym``),
los padres IS-A (``rdfs:subClassOf`` con recurso) y las restricciones existenciales
(``owl:someValuesFrom``) de las propiedades pedidas.
El archivo se comprueba con su suma SHA-256 antes de analizarlo: nunca se analiza un archivo
distinto del verificado.
"""

import hashlib
import xml.etree.ElementTree as ET
from collections.abc import Iterable
from dataclasses import dataclass, field
from pathlib import Path

RDF = "{http://www.w3.org/1999/02/22-rdf-syntax-ns#}"
RDFS = "{http://www.w3.org/2000/01/rdf-schema#}"
OWL = "{http://www.w3.org/2002/07/owl#}"
FMA_NS = "http://purl.org/sig/ont/fma/"
FMA = "{" + FMA_NS + "}"


class OntologyError(Exception):
    """El archivo no es la versión verificada o no se puede leer."""


@dataclass(frozen=True)
class FmaClass:
    label: str
    parents: tuple[str, ...] = ()
    relations: dict[str, tuple[str, ...]] = field(default_factory=dict)
    synonyms: tuple[str, ...] = ()


@dataclass
class Ontology:
    version: str
    classes: dict[str, FmaClass]

    def label(self, concept: str) -> str:
        found = self.classes.get(concept)
        return found.label if found else ""

    def parents(self, concept: str) -> tuple[str, ...]:
        found = self.classes.get(concept)
        return found.parents if found else ()

    def related(self, concept: str, prop: str) -> tuple[str, ...]:
        found = self.classes.get(concept)
        return found.relations.get(prop, ()) if found else ()

    def synonyms(self, concept: str) -> tuple[str, ...]:
        found = self.classes.get(concept)
        return found.synonyms if found else ()


def concept_id(iri: str) -> str | None:
    """``http://purl.org/sig/ont/fma/fma13303`` → ``FMA13303``; None si no es una clase de FMA."""
    if not iri.startswith(FMA_NS):
        return None
    local = iri[len(FMA_NS) :]
    if not local.startswith("fma") or not local[3:].isdigit():
        return None
    return "FMA" + local[3:]


def sha256_of(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1 << 20), b""):
            digest.update(chunk)
    return digest.hexdigest()


def read_ontology(path: Path, expected_sha256: str, properties: Iterable[str]) -> Ontology:
    """Lee las clases de FMA con las propiedades pedidas, tras comprobar la suma del archivo."""
    try:
        actual = sha256_of(path)
    except OSError as exc:
        raise OntologyError(f"No se puede leer {path}: {exc}") from exc
    if actual != expected_sha256:
        raise OntologyError(
            f"{path.name}: la suma SHA-256 no coincide con la verificada "
            f"({actual} ≠ {expected_sha256})."
        )
    wanted = frozenset(properties)
    classes: dict[str, FmaClass] = {}
    version = ""
    depth = 0
    # El contenido ya está verificado (es la versión oficial, por su suma) y expat ≥ 2.4.1
    # limita la expansión de entidades.
    events = ET.iterparse(path, events=("start", "end"))  # noqa: S314
    try:
        for event, element in events:
            if event == "start":
                depth += 1
                continue
            depth -= 1
            if depth != 1:
                continue
            if element.tag == OWL + "Class":
                concept = concept_id(element.get(RDF + "about", ""))
                if concept is not None:
                    classes[concept] = _read_class(element, wanted)
            elif element.tag == OWL + "Ontology":
                info = element.find(OWL + "versionInfo")
                version = (info.text or "").strip() if info is not None else ""
            element.clear()
    except ET.ParseError as exc:
        raise OntologyError(f"{path.name}: XML no válido ({exc}).") from exc
    return Ontology(version=version, classes=classes)


def _read_class(element: ET.Element, wanted: frozenset[str]) -> FmaClass:
    label = ""
    parents: list[str] = []
    synonyms: list[str] = []
    relations: dict[str, list[str]] = {}
    for child in element:
        if child.tag == RDFS + "label":
            label = (child.text or "").strip()
        elif child.tag == FMA + "synonym":
            synonym = (child.text or "").strip()
            if synonym:
                synonyms.append(synonym)
        elif child.tag == RDFS + "subClassOf":
            resource = child.get(RDF + "resource")
            if resource is not None:
                parent = concept_id(resource)
                if parent is not None:
                    parents.append(parent)
                continue
            restriction = child.find(OWL + "Restriction")
            if restriction is None:
                continue
            on_property = restriction.find(OWL + "onProperty")
            value = restriction.find(OWL + "someValuesFrom")
            if on_property is None or value is None:
                continue
            name = on_property.get(RDF + "resource", "").removeprefix(FMA_NS)
            target = concept_id(value.get(RDF + "resource", ""))
            if name in wanted and target is not None:
                relations.setdefault(name, []).append(target)
    return FmaClass(
        label=label,
        parents=tuple(parents),
        relations={name: tuple(targets) for name, targets in relations.items()},
        synonyms=tuple(synonyms),
    )
