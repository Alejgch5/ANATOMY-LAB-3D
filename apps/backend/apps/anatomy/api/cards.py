"""Fichas y relaciones publicadas tal como las sirve la API.

Las usan los endpoints de una estructura (views.py) y los paquetes sin conexión de la app
móvil (apps.offline, ADR 0043), que deben dar exactamente el mismo contenido.
"""

from typing import Any
from uuid import UUID

from ..choices import RelationDirection
from ..models import PublishedRelationship, PublishedStructure, RelationshipType
from . import serializers as s


def structure_reference(published: PublishedStructure) -> dict[str, Any]:
    return {
        "id": published.structure_id,
        "code": published.code,
        "type": published.structure_type,
        "name": s.trilingual(published),
    }


def neighbours(edges, attribute: str) -> list[dict[str, Any]]:
    """Padres o hijos publicados de una estructura (``attribute``: «parent» o «child»)."""
    return [
        {
            **structure_reference(getattr(edge, attribute).published),
            "hierarchy_type": edge.hierarchy_type,
        }
        for edge in edges
    ]


def structure_card(published: PublishedStructure, parents, children) -> dict[str, Any]:
    """Ficha completa: la instantánea publicada, su jerarquía y su revisión académica."""
    return {
        **published.card,
        "parents": neighbours(parents, "parent"),
        "children": neighbours(children, "child"),
        "academic_review": s.academic_review(published),
        "published_at": published.published_at,
    }


def relation_view(
    relationship: PublishedRelationship, structure_id: UUID, kind: RelationshipType
) -> dict[str, Any]:
    """Una relación vista desde ``structure_id``: tipo canónico si es el origen e inverso si
    es el destino. Lleva ``_order`` para ordenar; ``sort_relations`` lo retira."""
    data = relationship.data
    outgoing = relationship.source_id == structure_id
    if outgoing:
        code, label = kind.code, {"es": kind.label_es, "en": kind.label_en}
        related, own, other = relationship.target, data["source_landmark"], data["target_landmark"]
    else:
        code, label = kind.inverse_code, {"es": kind.inverse_label_es, "en": kind.inverse_label_en}
        related, own, other = relationship.source, data["target_landmark"], data["source_landmark"]
    if kind.is_symmetric:
        direction = RelationDirection.SYMMETRIC
    else:
        direction = RelationDirection.OUTGOING if outgoing else RelationDirection.INCOMING
    return {
        "id": relationship.relationship_id,
        "type": code,
        "canonical_type": kind.code,
        "direction": direction,
        "category": kind.category,
        "label": label,
        "related_structure": structure_reference(related.published),
        "modality": data["modality"],
        "structure_landmark": own,
        "related_landmark": other,
        "context": data["context"],
        "description": data["description"],
        "citations": data["citations"],
        "version": relationship.version,
        "is_fictitious": relationship.is_fictitious,
        "academic_review": s.academic_review(relationship),
        "_order": (kind.display_order, related.published.name_es),
    }


def sort_relations(items: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Por tipo de relación y nombre de la estructura relacionada."""
    items.sort(key=lambda item: item.pop("_order"))
    return items
