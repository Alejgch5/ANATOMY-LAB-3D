"""De las aserciones de FMA a relaciones entre las estructuras genéricas del proyecto.

Reglas (ADR 0036), sin inferencias que FMA no contenga:

1. **Estructura de una clase.** Una clase de FMA corresponde a una estructura del proyecto si es
   su concepto o si desciende de él por IS-A, y se toma el antepasado más cercano: «Right
   humerus» (FMA23525) es un «Humerus» (FMA13303). El lado está en el mapeo (ADR 0015).
2. **Objeto que no es una estructura.** Según la propiedad:
   - origen, inserción y unión (``part``): se sube por IS-A y por «parte de» (regional o
     constitucional) hasta la estructura más cercana: «Deltoid tuberosity of humerus» → húmero;
   - irrigación y drenaje venoso (``branch``): por IS-A y por ``branch_of`` hasta el vaso más
     cercano que sea una estructura: una arteria irriga por sus ramas;
   - inervación (``nerve``): por ``branch_of`` hasta el primer nervio con nombre propio (sin
     «branch», «ramus», «nerve to», «(n)»...), que pasa a ser una estructura del proyecto aunque
     BodyParts3D no tenga su malla; «Peripheral segment of radial nerve» es el nervio radial
     (parte regional) y «Right femoral nerve», el nervio femoral;
   - ramas, tributarias y continuidad (``isa``): solo la correspondencia directa, para que «es
     rama de» siga siendo una rama directa.
   El camino recorrido queda en las aserciones de cada relación.
3. **Simétricas** una sola vez, con los extremos en orden; **reflexivas**, excluidas.
4. **Tipos.** Una relación cuyos extremos no admite la regla del proyecto
   (``apps/anatomy/rules.py``) se excluye con su motivo.
"""

import re
from collections import defaultdict
from collections.abc import Callable, Iterable
from dataclasses import dataclass, field
from typing import Any

from .owl import Ontology

# Propiedad simétrica de FMA → tipo de relación del proyecto (relationship_types).
SYMMETRIC_PROPERTIES = {"articulates_with": "ARTICULATES_WITH"}


@dataclass(frozen=True)
class Directional:
    type_code: str
    reverse: bool  # True: la estructura del objeto es el origen (el nervio inerva al músculo)
    resolver: str  # isa, part, branch o nerve
    modality: str = ""


DIRECTIONAL_PROPERTIES: dict[str, Directional] = {
    "has_origin": Directional("ORIGINATES_FROM", reverse=False, resolver="part"),
    "has_insertion": Directional("INSERTS_INTO", reverse=False, resolver="part"),
    "attaches_to": Directional("ATTACHED_TO", reverse=False, resolver="part"),
    "nerve_supply": Directional("INNERVATES", reverse=True, resolver="nerve"),
    "arterial_supply": Directional("SUPPLIES", reverse=True, resolver="branch"),
    "venous_drainage": Directional(
        "DRAINS_TO", reverse=False, resolver="branch", modality="VENOUS"
    ),
    "tributary_of": Directional("DRAINS_TO", reverse=False, resolver="isa", modality="VENOUS"),
    "branch_of": Directional("BRANCH_OF", reverse=False, resolver="isa"),
    "continuous_distally_with": Directional("CONTINUES_AS", reverse=False, resolver="isa"),
}

PART_OF = ("regional_part_of", "constitutional_part_of")
PROPERTIES = frozenset({*SYMMETRIC_PROPERTIES, *DIRECTIONAL_PROPERTIES, *PART_OF, "branch_of"})

REFLEXIVE_SIDES = "Reflexiva al quitar el lado: une la estructura izquierda y la derecha."

BRANCH_LIKE = re.compile(r"(branch|ramus|\bnerve to\b|\(\d+\)|\(n\)|twig|filament)", re.I)
SEGMENT_OF = re.compile(r"^peripheral segment of ", re.I)
SIDE = re.compile(r"\b(left|right)\b", re.I)

NOTICE = (
    "Generado por «python manage.py extract_fma_relations» desde FMA 5.1.0 (CC BY 4.0). No "
    "editar a mano. Cada relación conserva las aserciones de FMA que la respaldan y el camino "
    "recorrido; la correspondencia con las estructuras del proyecto sigue las reglas del ADR "
    "0036 y está pendiente de revisión académica (ADR 0032). «structures» son los nervios con "
    "nombre que la inervación necesita y que BodyParts3D no modela."
)


@dataclass(frozen=True, order=True)
class Assertion:
    subject: str
    prop: str
    object: str
    path: tuple[str, ...] = ()

    def as_dict(self, ontology: Ontology) -> dict[str, Any]:
        data: dict[str, Any] = {
            "subject": self.subject,
            "subject_label": ontology.label(self.subject),
            "property": self.prop,
            "object": self.object,
            "object_label": ontology.label(self.object),
        }
        if self.path:
            data["via"] = [{"fma": item, "label": ontology.label(item)} for item in self.path]
        return data


class StructureIndex:
    """Asigna cada clase de FMA a las estructuras del proyecto (reglas 1 y 2)."""

    def __init__(self, ontology: Ontology, structures: Iterable[str]) -> None:
        self.ontology = ontology
        self.structures = set(structures)
        self._cache: dict[str, frozenset[str]] = {}
        self.added: dict[str, dict[str, Any]] = {}  # nervios con nombre que se incorporan

    def structures_of(self, concept: str) -> frozenset[str]:
        if concept in self.structures:
            return frozenset({concept})
        cached = self._cache.get(concept)
        if cached is None:
            cached = self._nearest(concept, lambda current: self.ontology.parents(current))[0]
            self._cache[concept] = cached
        return cached

    def _nearest(
        self, concept: str, edges: Callable[[str], Iterable[str]]
    ) -> tuple[frozenset[str], dict[str, str]]:
        """Estructuras más cercanas por las aristas dadas (BFS por niveles) y sus padres."""
        seen = {concept}
        parent: dict[str, str] = {}
        frontier = [concept]
        while frontier:
            found: set[str] = set()
            following: list[str] = []
            for current in frontier:
                for target in edges(current):
                    if target in seen:
                        continue
                    seen.add(target)
                    parent[target] = current
                    if target in self.structures:
                        found.add(target)
                    else:
                        following.append(target)
            if found:
                return frozenset(found), parent
            frontier = following
        return frozenset(), parent

    @staticmethod
    def _path(parent: dict[str, str], start: str, end: str) -> tuple[str, ...]:
        path = [end]
        while path[-1] != start:
            path.append(parent[path[-1]])
        return tuple(reversed(path))

    def resolve(self, concept: str, resolver: str) -> list[tuple[str, tuple[str, ...]]]:
        """Estructuras del objeto con el camino recorrido (vacío si es directo por IS-A)."""
        direct = self.structures_of(concept)
        if direct or resolver == "isa":
            return [(structure, ()) for structure in sorted(direct)]
        if resolver == "nerve":
            nerve = self._named_nerve(concept)
            return [nerve] if nerve else []
        names = PART_OF if resolver == "part" else ("branch_of",)

        def edges(current: str) -> list[str]:
            related = [t for name in names for t in self.ontology.related(current, name)]
            return [*self.ontology.parents(current), *related]

        found, parent = self._nearest(concept, edges)
        return [(structure, self._path(parent, concept, structure)) for structure in sorted(found)]

    def _named_nerve(self, concept: str) -> tuple[str, tuple[str, ...]] | None:
        path = [concept]
        current = concept
        for _ in range(12):
            if current in self.structures:
                return current, tuple(path)
            label = self.ontology.label(current)
            if not BRANCH_LIKE.search(label):
                break
            ups = self.ontology.related(current, "branch_of")
            if len(ups) != 1:
                return None
            current = ups[0]
            path.append(current)
        else:
            return None
        if SEGMENT_OF.search(self.ontology.label(current)):
            wholes = self.ontology.related(current, "regional_part_of")
            if len(wholes) != 1:
                return None
            current = wholes[0]
            path.append(current)
        paired = False
        if SIDE.search(self.ontology.label(current)):
            generic = self._generic(current)
            if generic is None:
                return None
            current, paired = generic, True
            path.append(current)
        direct = self.structures_of(current)
        if direct:
            return sorted(direct)[0], tuple(path)
        label = self.ontology.label(current)
        if not label or BRANCH_LIKE.search(label):
            return None
        entry = self.added.setdefault(current, {"fma": current, "label": label, "paired": False})
        entry["paired"] = entry["paired"] or paired
        self.structures.add(current)
        self._cache.clear()
        return current, tuple(path)

    def _generic(self, concept: str) -> str | None:
        target = SIDE.sub("", self.ontology.label(concept)).replace("  ", " ").strip().lower()
        for parent in self.ontology.parents(concept):
            if self.ontology.label(parent).lower() == target:
                return parent
        return None


@dataclass
class Found:
    relationships: dict[tuple[str, str, str], list[Assertion]] = field(
        default_factory=lambda: defaultdict(list)
    )
    excluded: dict[tuple[str, str, str, str], list[Assertion]] = field(
        default_factory=lambda: defaultdict(list)
    )


def extract(
    index: StructureIndex, type_check: Callable[[str, str, str], str] | None = None
) -> Found:
    """Relaciones simétricas y dirigidas entre las estructuras del índice."""
    found = Found()
    ontology = index.ontology
    for subject in sorted(ontology.classes):
        for prop, type_code in SYMMETRIC_PROPERTIES.items():
            objects = ontology.related(subject, prop)
            sources = index.structures_of(subject) if objects else frozenset()
            for obj in objects:
                assertion = Assertion(subject, prop, obj)
                for first in sources:
                    for second in index.structures_of(obj):
                        if first == second:
                            found.excluded[(type_code, first, first, REFLEXIVE_SIDES)].append(
                                assertion
                            )
                        else:
                            key = (type_code, min(first, second), max(first, second))
                            found.relationships[key].append(assertion)
        for prop, rule in DIRECTIONAL_PROPERTIES.items():
            objects = ontology.related(subject, prop)
            subjects = index.structures_of(subject) if objects else frozenset()
            if not subjects:
                continue
            for obj in objects:
                for structure, path in index.resolve(obj, rule.resolver):
                    assertion = Assertion(subject, prop, obj, path)
                    for own in subjects:
                        source, target = (structure, own) if rule.reverse else (own, structure)
                        if source == target:
                            reason = "Reflexiva: el objeto corresponde a la misma estructura."
                            found.excluded[(rule.type_code, source, target, reason)].append(
                                assertion
                            )
                            continue
                        problem = type_check(rule.type_code, source, target) if type_check else ""
                        if problem:
                            found.excluded[(rule.type_code, source, target, problem)].append(
                                assertion
                            )
                            continue
                        found.relationships[(rule.type_code, source, target)].append(assertion)
    return found


def relations_document(
    ontology: Ontology,
    structures: Iterable[str],
    release: dict[str, Any],
    type_check: Callable[[str, str, str], str] | None = None,
) -> dict[str, Any]:
    """Documento JSON con las relaciones de FMA entre las estructuras dadas."""
    structures = frozenset(structures)
    index = StructureIndex(ontology, structures)
    found = extract(index, type_check)
    modality = {rule.type_code: rule.modality for rule in DIRECTIONAL_PROPERTIES.values()}
    return {
        "_aviso": NOTICE,
        "source": release,
        "structures": len(structures),
        "missing_in_fma": sorted(structures - ontology.classes.keys()),
        "fma_structures": [index.added[key] for key in sorted(index.added)],
        "relationships": [
            {
                "type": type_code,
                "source": source,
                "target": target,
                "modality": modality.get(type_code, ""),
                "evidence": [item.as_dict(ontology) for item in sorted(set(assertions))],
            }
            for (type_code, source, target), assertions in sorted(found.relationships.items())
        ],
        "excluded": [
            {
                "type": type_code,
                "source": source,
                "target": target,
                "reason": reason,
                "evidence": [item.as_dict(ontology) for item in sorted(set(assertions))],
            }
            for (type_code, source, target, reason), assertions in sorted(found.excluded.items())
        ],
    }
