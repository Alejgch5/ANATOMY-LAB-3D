"""Proyección de las actividades publicadas en ``published_learning_items``."""

from datetime import datetime
from typing import Any

from apps.anatomy.services.text import normalize_search
from apps.core.editorial import initial_review_state
from apps.references.usage import project_citations, snapshot_source_ids, unproject_citations

from .models import LearningItem, PublishedLearningItem
from .scenes import scene_structure_ids


def _structure_ids(snapshot: dict[str, Any]) -> list[str]:
    """Estructuras clave y todas las que aparecen en los pasos (contenido relacionado)."""
    ids = [ref["id"] for ref in snapshot["structures"]]
    for step in snapshot["steps"]:
        ids.extend(ref["id"] for ref in step.get("remove", []) + step.get("identify", []))
        if step.get("structure"):
            ids.append(step["structure"]["id"])
        ids.extend(sorted(scene_structure_ids(step.get("scene"))))
    for question in snapshot.get("questions", []):
        if question.get("structure"):
            ids.append(question["structure"]["id"])
    return list(dict.fromkeys(ids))


def _search_text(snapshot: dict[str, Any]) -> str:
    parts = [*snapshot["title"].values(), *snapshot["summary"].values()]
    for ref in snapshot["structures"]:
        parts.extend(ref["name"].values())
    return normalize_search(" ".join(part for part in parts if part))


def project_item(item: LearningItem, snapshot: dict[str, Any], published_at: datetime) -> None:
    region = snapshot["region"]
    PublishedLearningItem.objects.update_or_create(
        item_id=item.pk,
        defaults={
            "kind": item.kind,
            "slug": item.slug,
            "version": snapshot["version"],
            "title_es": item.title_es,
            "title_en": item.title_en,
            "level": item.level,
            "estimated_minutes": item.estimated_minutes,
            "access": item.access,
            "region_code": region["code"] if region else "",
            "asset_id": item.asset_id,
            "structure_ids": _structure_ids(snapshot),
            # Casos clínicos: el número de preguntas.
            "step_count": len(snapshot["steps"]) or len(snapshot.get("questions", [])),
            "search_text": _search_text(snapshot),
            "data": snapshot,
            "is_fictitious": item.is_fictitious,
            "published_at": published_at,
            **initial_review_state(item),
        },
    )
    project_citations(item.kind, item.pk, snapshot_source_ids(snapshot))


def unproject_item(item: LearningItem) -> None:
    PublishedLearningItem.objects.filter(item_id=item.pk).delete()
    unproject_citations(item.kind, item.pk)
