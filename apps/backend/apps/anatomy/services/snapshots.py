"""Instantáneas de las unidades editoriales (lo que se publica y se versiona).

Una instantánea es un diccionario serializable con todo el contenido revisado de la
unidad en el momento de publicarla. Se guarda en ``content_versions`` y alimenta las
tablas de lectura públicas (ADR 0012).
"""

from typing import Any

from ..choices import NameLanguage, NameType
from ..models import AnatomicalStructure, StructureRelationship
from ..rules import DETAIL_KIND_BY_TYPE

NAME_TYPE_KEYS = {
    NameType.SYNONYM: "synonyms",
    NameType.EPONYM: "eponyms",
    NameType.ABBREVIATION: "abbreviations",
    NameType.OBSOLETE: "obsolete",
}

DETAIL_FIELDS: dict[str, tuple[tuple[str, ...], tuple[str, ...]]] = {
    # tipo de detalle: (campos simples, textos bilingües)
    "muscle": ((), ("action",)),
    "nerve": (("roots", "fiber_type"), ("trajectory",)),
    "bone": (("bone_shape",), ()),
    "joint": (("joint_class", "synovial_subtype"), ("capsule", "axes", "movements", "stability")),
    "vessel": ((), ("trajectory",)),
    "organ": ((), ("location",)),
    "ligament": (("ligament_type",), ()),
}


def bilingual(obj: Any, field: str) -> dict[str, str]:
    return {"es": getattr(obj, f"{field}_es"), "en": getattr(obj, f"{field}_en")}


def source_reference(source: Any) -> dict[str, Any] | None:
    if source is None:
        return None
    return {
        "id": str(source.id),
        "type": source.source_type,
        "citation": source.short_citation,
        "title": source.title,
        "authors": source.authors,
        "year": source.year,
        "doi": source.doi,
        "pmid": source.pmid,
        "isbn": source.isbn,
        "url": source.url,
        "is_fictitious": source.is_fictitious,
    }


def landmark_reference(landmark: Any) -> dict[str, Any] | None:
    if landmark is None:
        return None
    return {
        "id": str(landmark.id),
        "type": landmark.landmark_type,
        "name": {"es": landmark.name_es, "en": landmark.name_en, "la": landmark.name_la},
    }


def _citations(citations: Any) -> list[dict[str, Any]]:
    return [
        {
            "source": source_reference(citation.source),
            "scope": citation.scope,
            "locator": citation.locator,
            "landmark_id": str(citation.landmark_id) if citation.landmark_id else None,
            "variant_id": str(citation.variant_id) if citation.variant_id else None,
        }
        for citation in citations
    ]


def _details(structure: AnatomicalStructure) -> dict[str, Any] | None:
    kind = DETAIL_KIND_BY_TYPE.get(structure.structure_type)
    if kind is None:
        return None
    detail = getattr(structure, f"{kind}detail", None)
    if detail is None:
        return None
    simple, texts = DETAIL_FIELDS[kind]
    data: dict[str, Any] = {"kind": kind}
    data.update({field: getattr(detail, field) or None for field in simple})
    data.update({field: bilingual(detail, field) for field in texts})
    if kind == "joint":
        data["articular_surfaces"] = [
            landmark_reference(landmark) for landmark in detail.articular_surfaces.all()
        ]
    return data


def load_structure(pk: Any) -> AnatomicalStructure:
    detail_relations = [f"{kind}detail" for kind in sorted(set(DETAIL_KIND_BY_TYPE.values()))]
    return (
        AnatomicalStructure.objects.select_related(*detail_relations)
        .prefetch_related(
            "names__source",
            "system_links__system",
            "region_links__region",
            "parent_links",
            "landmarks",
            "variants",
            "external_ids",
            "citations__source",
            "jointdetail__articular_surfaces",
        )
        .get(pk=pk)
    )


def structure_snapshot(structure: AnatomicalStructure, version: int) -> dict[str, Any]:
    structure = load_structure(structure.pk)
    names: dict[str, dict[str, Any]] = {
        language: {"preferred": "", **{key: [] for key in NAME_TYPE_KEYS.values()}}
        for language in NameLanguage.values
    }
    terminology = []
    for name in structure.names.all():
        if name.name_type == NameType.PREFERRED:
            names[name.language]["preferred"] = name.text
        else:
            names[name.language][NAME_TYPE_KEYS[name.name_type]].append(name.text)
        terminology.append(
            {
                "language": name.language,
                "type": name.name_type,
                "text": name.text,
                "source": source_reference(name.source),
                "source_locator": name.source_locator,
            }
        )
    return {
        "id": str(structure.id),
        "code": structure.code,
        "version": version,
        "type": structure.structure_type,
        "layer": structure.layer or None,
        "precision_level": structure.precision_level,
        "names": names,
        "terminology": terminology,
        "description": bilingual(structure, "description"),
        "function": bilingual(structure, "function"),
        "clinical_notes": bilingual(structure, "clinical_notes"),
        "systems": [
            {"code": link.system.code, "is_primary": link.is_primary}
            for link in structure.system_links.all()
        ],
        "regions": [
            {"code": link.region.code, "is_primary": link.is_primary}
            for link in structure.region_links.all()
        ],
        "parents": [
            {
                "structure_id": str(link.parent_id),
                "hierarchy_type": link.hierarchy_type,
                "display_order": link.display_order,
            }
            for link in structure.parent_links.all()
        ],
        "details": _details(structure),
        "landmarks": [
            {
                **landmark_reference(landmark),
                "description": bilingual(landmark, "description"),
                "is_palpable": landmark.is_palpable,
            }
            for landmark in structure.landmarks.all()
        ],
        "variants": [
            {
                "id": str(variant.id),
                "title": bilingual(variant, "title"),
                "description": bilingual(variant, "description"),
                "prevalence_percent": (
                    str(variant.prevalence_percent)
                    if variant.prevalence_percent is not None
                    else None
                ),
                "clinical_significance": bilingual(variant, "clinical_significance"),
                "display_order": variant.display_order,
            }
            for variant in structure.variants.all()
        ],
        "external_ids": [
            {"system": item.system, "value": item.value} for item in structure.external_ids.all()
        ],
        "citations": _citations(structure.citations.all()),
        "is_fictitious": structure.is_fictitious,
    }


def relationship_snapshot(relationship: StructureRelationship, version: int) -> dict[str, Any]:
    relationship = (
        StructureRelationship.objects.select_related(
            "source",
            "target",
            "relationship_type",
            "source_landmark",
            "target_landmark",
            "context_region",
        )
        .prefetch_related("citations__source")
        .get(pk=relationship.pk)
    )
    kind = relationship.relationship_type
    return {
        "id": str(relationship.id),
        "version": version,
        "type": kind.code,
        "inverse_type": kind.inverse_code,
        "category": kind.category,
        "is_symmetric": kind.is_symmetric,
        "source": {"id": str(relationship.source_id), "code": relationship.source.code},
        "target": {"id": str(relationship.target_id), "code": relationship.target.code},
        "modality": relationship.modality or None,
        "source_landmark": landmark_reference(relationship.source_landmark),
        "target_landmark": landmark_reference(relationship.target_landmark),
        "context": {
            "region": relationship.context_region_id,
            "note": bilingual(relationship, "context_note"),
        },
        "description": bilingual(relationship, "description"),
        "citations": _citations(relationship.citations.all()),
        "is_fictitious": relationship.is_fictitious,
    }
