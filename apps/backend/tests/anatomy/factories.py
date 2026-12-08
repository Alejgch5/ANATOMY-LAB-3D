"""Constructores de datos FICTICIOS para las pruebas del módulo anatómico.

Todos los nombres llevan el prefijo [FICTICIO]/[FICTITIOUS], las fuentes usan el
dominio reservado example.com y todo se marca con is_fictitious=True: nada de esto es
contenido anatómico real.
"""

from itertools import count
from typing import Any

from apps.anatomy.choices import NameLanguage, NameType, StructureType
from apps.anatomy.models import (
    AnatomicalCitation,
    AnatomicalStructure,
    RelationshipType,
    StructureName,
    StructureRelationship,
    StructureSystem,
)
from apps.anatomy.services.editorial import apply_transition
from apps.core.editorial import EditorialAction
from apps.references.models import BibliographicSource, SourceType

_sequence = count(1)


def make_source(**overrides: Any) -> BibliographicSource:
    number = next(_sequence)
    data = {
        "source_type": SourceType.BOOK,
        "title": f"[FICTICIO] Fuente de prueba {number}",
        "authors": "Autoría Ficticia",
        "year": 2026,
        "url": f"https://example.com/fuente-ficticia-{number}",
        "is_fictitious": True,
    }
    data.update(overrides)
    return BibliographicSource.objects.create(**data)


def make_structure(
    label: str | None = None,
    *,
    structure_type: str = StructureType.MUSCLE,
    system: str | None = "muscular",
    names: bool = True,
    description: bool = True,
    cite: bool = True,
    fictitious: bool = True,
    **fields: Any,
) -> AnatomicalStructure:
    label = label or f"Estructura {next(_sequence)}"
    structure = AnatomicalStructure.objects.create(
        structure_type=structure_type,
        description_es="Descripción ficticia de prueba." if description else "",
        is_fictitious=fictitious,
        **fields,
    )
    if names:
        StructureName.objects.create(
            structure=structure,
            language=NameLanguage.ES,
            name_type=NameType.PREFERRED,
            text=f"[FICTICIO] {label}",
        )
        StructureName.objects.create(
            structure=structure,
            language=NameLanguage.EN,
            name_type=NameType.PREFERRED,
            text=f"[FICTITIOUS] {label}",
        )
    if system:
        StructureSystem.objects.create(structure=structure, system_id=system, is_primary=True)
    if cite:
        AnatomicalCitation.objects.create(
            source=make_source(is_fictitious=fictitious), structure=structure
        )
    return structure


def make_relationship(
    source: AnatomicalStructure,
    target: AnatomicalStructure,
    type_code: str,
    *,
    cite: bool = True,
    fictitious: bool = True,
    **fields: Any,
) -> StructureRelationship:
    relationship = StructureRelationship.objects.create(
        source=source,
        target=target,
        relationship_type=RelationshipType.objects.get(code=type_code),
        is_fictitious=fictitious,
        **fields,
    )
    if cite:
        AnatomicalCitation.objects.create(
            source=make_source(is_fictitious=fictitious), relationship=relationship
        )
    return relationship


def publish(unit: Any, author: Any, reviewer: Any) -> Any:
    """Recorre el flujo completo: envía ``author``, verifica y publica ``reviewer``."""
    unit = apply_transition(unit, EditorialAction.SUBMIT, author)
    unit = apply_transition(unit, EditorialAction.VERIFY, reviewer)
    return apply_transition(unit, EditorialAction.PUBLISH, reviewer)
