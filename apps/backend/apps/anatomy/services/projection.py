"""Actualiza las tablas de lectura publicadas a partir de una instantánea (ADR 0012)."""

from datetime import datetime
from typing import Any

from apps.core.editorial import initial_review_state
from apps.references.usage import project_citations, snapshot_source_ids, unproject_citations

from ..choices import VersionedEntityType
from ..models import (
    AnatomicalStructure,
    PublishedHierarchyEdge,
    PublishedRelationship,
    PublishedStructure,
    PublishedTerm,
    PublishedVariant,
    StructureRelationship,
)
from .text import glossary_key, normalize_search, term_initial


def _search_text(snapshot: dict[str, Any]) -> str:
    terms = [snapshot["code"]]
    for entry in snapshot["terminology"]:
        terms.append(entry["text"])
    return normalize_search(" ".join(terms))


def project_structure(
    structure: AnatomicalStructure, snapshot: dict[str, Any], published_at: datetime
) -> None:
    names = snapshot["names"]
    PublishedStructure.objects.update_or_create(
        structure=structure,
        defaults={
            "version": snapshot["version"],
            "code": snapshot["code"],
            "structure_type": snapshot["type"],
            "layer": snapshot["layer"] or "",
            "precision_level": snapshot["precision_level"],
            "name_es": names["es"]["preferred"],
            "name_en": names["en"]["preferred"],
            "name_la": names["la"]["preferred"],
            "search_text": _search_text(snapshot),
            "system_codes": [item["code"] for item in snapshot["systems"]],
            "region_codes": [item["code"] for item in snapshot["regions"]],
            "card": snapshot,
            "is_fictitious": snapshot["is_fictitious"],
            "published_at": published_at,
            **initial_review_state(structure),
        },
    )
    PublishedHierarchyEdge.objects.filter(child=structure).delete()
    PublishedHierarchyEdge.objects.bulk_create(
        PublishedHierarchyEdge(
            child=structure,
            parent_id=parent["structure_id"],
            hierarchy_type=parent["hierarchy_type"],
            display_order=parent["display_order"],
        )
        for parent in snapshot["parents"]
    )
    PublishedVariant.objects.filter(structure=structure).delete()
    PublishedVariant.objects.bulk_create(
        PublishedVariant(
            variant_id=variant["id"],
            structure=structure,
            display_order=variant["display_order"],
            data=variant,
        )
        for variant in snapshot["variants"]
    )
    project_terms(structure, snapshot)
    project_citations(VersionedEntityType.STRUCTURE, structure.pk, snapshot_source_ids(snapshot))


def project_terms(structure: AnatomicalStructure, snapshot: dict[str, Any]) -> None:
    """Glosario: un término por entrada de la terminología publicada."""
    PublishedTerm.objects.filter(structure=structure).delete()
    terms = []
    for entry in snapshot["terminology"]:
        normalized = glossary_key(entry["text"])
        terms.append(
            PublishedTerm(
                structure=structure,
                language=entry["language"],
                term_type=entry["type"],
                text=entry["text"],
                normalized=normalized,
                initial=term_initial(normalized),
                is_fictitious=snapshot["is_fictitious"],
            )
        )
    PublishedTerm.objects.bulk_create(terms)


def unproject_structure(structure: AnatomicalStructure) -> None:
    PublishedStructure.objects.filter(structure=structure).delete()
    PublishedHierarchyEdge.objects.filter(child=structure).delete()
    PublishedVariant.objects.filter(structure=structure).delete()
    PublishedTerm.objects.filter(structure=structure).delete()
    unproject_citations(VersionedEntityType.STRUCTURE, structure.pk)


def project_relationship(
    relationship: StructureRelationship, snapshot: dict[str, Any], published_at: datetime
) -> None:
    PublishedRelationship.objects.update_or_create(
        relationship=relationship,
        defaults={
            "version": snapshot["version"],
            "source_id": snapshot["source"]["id"],
            "target_id": snapshot["target"]["id"],
            "relationship_type_id": snapshot["type"],
            "modality": snapshot["modality"] or "",
            "data": snapshot,
            "is_fictitious": snapshot["is_fictitious"],
            "published_at": published_at,
            **initial_review_state(relationship),
        },
    )
    project_citations(
        VersionedEntityType.RELATIONSHIP, relationship.pk, snapshot_source_ids(snapshot)
    )


def unproject_relationship(relationship: StructureRelationship) -> None:
    PublishedRelationship.objects.filter(relationship=relationship).delete()
    unproject_citations(VersionedEntityType.RELATIONSHIP, relationship.pk)
