"""Listas de BodyParts3D 4.0: árbol IS-A (``isa_inclusion_relation_list.txt``) y mallas de
cada concepto (``isa_element_parts.txt``).

La lista de mallas es transitiva: cada archivo aparece bajo su concepto y bajo todos sus
antepasados. El concepto propio de un archivo es el más específico de los suyos (comprobado: es
único para las 2234 mallas y coincide con el de la cabecera OBJ cuando la hay; 17 archivos no
traen concepto en la cabecera y solo se identifican por la lista).
"""

from collections import defaultdict
from dataclasses import dataclass, field
from functools import cache


def _rows(text: str) -> list[list[str]]:
    return [line.rstrip("\r").split("\t") for line in text.split("\n")[1:] if line.strip()]


@dataclass
class Bp3dLists:
    parents: dict[str, list[str]] = field(default_factory=dict)
    names: dict[str, str] = field(default_factory=dict)
    concepts_of_file: dict[str, set[str]] = field(default_factory=dict)

    def __post_init__(self) -> None:
        self._ancestors = cache(self._compute_ancestors)

    def _compute_ancestors(self, concept: str) -> frozenset[str]:
        found: set[str] = set()
        stack = list(self.parents.get(concept, ()))
        while stack:
            parent = stack.pop()
            if parent not in found:
                found.add(parent)
                stack.extend(self.parents.get(parent, ()))
        return frozenset(found)

    def ancestors(self, concept: str) -> frozenset[str]:
        return self._ancestors(concept)

    def files(self) -> list[str]:
        return sorted(self.concepts_of_file)

    def concept_of(self, file: str) -> str:
        """Concepto más específico del archivo (el único que no es antepasado de otro)."""
        concepts = self.concepts_of_file[file]
        specific = [
            concept
            for concept in concepts
            if not any(other != concept and concept in self.ancestors(other) for other in concepts)
        ]
        if len(specific) != 1:
            raise ValueError(f"{file}: no tiene un concepto propio único ({sorted(specific)}).")
        return specific[0]


def read_lists(inclusion: str, elements: str) -> Bp3dLists:
    parents: dict[str, list[str]] = defaultdict(list)
    names: dict[str, str] = {}
    for parent, parent_name, child, child_name in _rows(inclusion):
        parents[child].append(parent)
        names[parent] = parent_name
        names[child] = child_name
    concepts_of_file: dict[str, set[str]] = defaultdict(set)
    for concept, name, file in _rows(elements):
        concepts_of_file[file].add(concept)
        names.setdefault(concept, name)
    return Bp3dLists(dict(parents), names, dict(concepts_of_file))
