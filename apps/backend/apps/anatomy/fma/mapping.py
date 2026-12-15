"""De las aserciones de FMA a relaciones entre las estructuras genéricas del proyecto.

Reglas (ADR 0036), sin inferencias que FMA no contenga:

1. Una clase de FMA corresponde a una estructura del proyecto si es su concepto o si
   desciende de él por IS-A, y se toma el antepasado más cercano: «Right humerus» (FMA23525)
   es un «Humerus» (FMA13303). El lado no se pierde: está en el mapeo de los nodos (ADR 0015).
2. Cada relación conserva todas las aserciones de FMA que la respaldan (sujeto, propiedad y
   objeto, con sus etiquetas), para que la revisión académica pueda comprobarlas.
3. Las relaciones simétricas se guardan una sola vez, con los extremos en orden.
4. No se guardan las que quedarían reflexivas al quitar el lado (el parietal izquierdo con el
   derecho): se informan aparte, porque una estructura no puede relacionarse consigo misma.
"""

from collections import defaultdict, deque
from collections.abc import Iterable
from dataclasses import dataclass
from typing import Any

from .owl import Ontology

# Propiedad simétrica de FMA → tipo de relación del proyecto (relationship_types).
SYMMETRIC_PROPERTIES = {"articulates_with": "ARTICULATES_WITH"}

PROPERTIES = frozenset(SYMMETRIC_PROPERTIES)

NOTICE = (
    "Generado por «python manage.py extract_fma_relations» desde FMA 5.1.0 (CC BY 4.0). No "
    "editar a mano. Cada relación conserva las aserciones de FMA que la respaldan; la "
    "correspondencia con las estructuras genéricas del proyecto sigue las reglas del ADR 0036 "
    "y está pendiente de revisión académica (ADR 0032)."
)


@dataclass(frozen=True, order=True)
class Assertion:
    subject: str
    prop: str
    object: str

    def as_dict(self, ontology: Ontology) -> dict[str, str]:
        return {
            "subject": self.subject,
            "subject_label": ontology.label(self.subject),
            "property": self.prop,
            "object": self.object,
            "object_label": ontology.label(self.object),
        }


class StructureIndex:
    """Asigna cada clase de FMA a las estructuras genéricas del proyecto (regla 1)."""

    def __init__(self, ontology: Ontology, structures: Iterable[str]) -> None:
        self.ontology = ontology
        self.structures = frozenset(structures)
        self._cache: dict[str, frozenset[str]] = {}

    def structures_of(self, concept: str) -> frozenset[str]:
        if concept in self.structures:
            return frozenset({concept})
        cached = self._cache.get(concept)
        if cached is not None:
            return cached
        found: set[str] = set()
        seen = {concept}
        queue = deque([concept])
        while queue:
            for parent in self.ontology.parents(queue.popleft()):
                if parent in seen:
                    continue
                seen.add(parent)
                if parent in self.structures:
                    found.add(parent)  # el más cercano: no se sigue subiendo por esta rama
                else:
                    queue.append(parent)
        result = frozenset(found)
        self._cache[concept] = result
        return result


@dataclass
class SymmetricRelations:
    pairs: dict[tuple[str, str], list[Assertion]]
    reflexive: dict[str, list[Assertion]]


def symmetric_relations(index: StructureIndex, prop: str) -> SymmetricRelations:
    pairs: dict[tuple[str, str], list[Assertion]] = defaultdict(list)
    reflexive: dict[str, list[Assertion]] = defaultdict(list)
    for subject in sorted(index.ontology.classes):
        objects = index.ontology.related(subject, prop)
        subject_structures = index.structures_of(subject) if objects else frozenset()
        for obj in objects:
            assertion = Assertion(subject, prop, obj)
            for first in subject_structures:
                for second in index.structures_of(obj):
                    if first == second:
                        reflexive[first].append(assertion)
                    else:
                        pairs[(min(first, second), max(first, second))].append(assertion)
    return SymmetricRelations(dict(pairs), dict(reflexive))


def relations_document(
    ontology: Ontology, structures: Iterable[str], release: dict[str, Any]
) -> dict[str, Any]:
    """Documento JSON con las relaciones de FMA entre las estructuras dadas."""
    structures = frozenset(structures)
    index = StructureIndex(ontology, structures)
    relationships: list[dict[str, Any]] = []
    excluded: list[dict[str, Any]] = []
    for prop, type_code in SYMMETRIC_PROPERTIES.items():
        found = symmetric_relations(index, prop)
        relationships.extend(
            {
                "type": type_code,
                "source": first,
                "target": second,
                "evidence": [item.as_dict(ontology) for item in sorted(set(assertions))],
            }
            for (first, second), assertions in sorted(found.pairs.items())
        )
        excluded.extend(
            {
                "type": type_code,
                "structure": structure,
                "reason": "Reflexiva al quitar el lado: une la estructura izquierda y la derecha.",
                "evidence": [item.as_dict(ontology) for item in sorted(set(assertions))],
            }
            for structure, assertions in sorted(found.reflexive.items())
        )
    return {
        "_aviso": NOTICE,
        "source": release,
        "structures": len(structures),
        "missing_in_fma": sorted(structures - ontology.classes.keys()),
        "relationships": relationships,
        "excluded": excluded,
    }
