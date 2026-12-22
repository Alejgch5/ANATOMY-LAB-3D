"""Proyección del índice de citas publicadas (``published_citations``)."""

from collections.abc import Iterable
from typing import Any

from .models import PublishedCitation
from .snapshot_sources import snapshot_source_ids

__all__ = ["project_citations", "snapshot_source_ids", "unproject_citations"]


def project_citations(entity_type: str, entity_id: Any, source_ids: Iterable[str]) -> None:
    PublishedCitation.objects.filter(entity_type=entity_type, entity_id=entity_id).delete()
    PublishedCitation.objects.bulk_create(
        PublishedCitation(source_id=source_id, entity_type=entity_type, entity_id=entity_id)
        for source_id in dict.fromkeys(source_ids)
    )


def unproject_citations(entity_type: str, entity_id: Any) -> None:
    PublishedCitation.objects.filter(entity_type=entity_type, entity_id=entity_id).delete()
