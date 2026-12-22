"""Estado de la revisión académica de una versión publicada (lo usan las proyecciones)."""

from datetime import datetime
from typing import Any

from apps.core.editorial import AcademicStatus

from .choices import ReviewDecision


def status_for(
    entity_type: str, entity_id: Any, version: int, is_fictitious: bool
) -> tuple[str, datetime | None]:
    """Estado y fecha de la última decisión sobre esa versión.

    Los datos ficticios no se revisan. Las observaciones sin decisión no cambian el estado, y
    las revisiones de versiones anteriores no cuentan: cada versión publicada se revisa.
    """
    from .models import AcademicReview  # Evita importar modelos al cargar las proyecciones.

    if is_fictitious:
        return AcademicStatus.NOT_APPLICABLE, None
    review = (
        AcademicReview.objects.filter(entity_type=entity_type, entity_id=entity_id, version=version)
        .exclude(decision=ReviewDecision.COMMENT)
        .order_by("-created_at")
        .first()
    )
    if review is None:
        return AcademicStatus.PENDING, None
    status = (
        AcademicStatus.APPROVED
        if review.decision == ReviewDecision.APPROVED
        else AcademicStatus.CHANGES_REQUESTED
    )
    return status, review.created_at
