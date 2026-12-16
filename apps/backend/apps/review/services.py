"""Casos de uso de la revisión académica (ADR 0032).

La revisión es progresiva: no bloquea la publicación ni la integración de modelos 3D. Cada
versión publicada de contenido real queda «pendiente» hasta que un revisor académico la
aprueba o la devuelve para corrección con observaciones. Las revisiones forman un historial
inmutable (academic_reviews) y quedan también en audit_logs.
"""

from collections.abc import Iterable
from typing import Any

from django.db import transaction
from django.db.models import QuerySet
from django.utils.translation import gettext as _

from apps.accounts.roles import RoleCode
from apps.anatomy.services.editorial import handler_for
from apps.core import audit
from apps.core.models import AuditAction

from .choices import ReviewAspect, ReviewDecision
from .models import AcademicReview, ReviewerProfile
from .status import status_for


class ReviewError(Exception):
    """La revisión no se puede registrar; ``messages`` explica por qué."""

    def __init__(self, messages: list[str]):
        super().__init__("; ".join(messages))
        self.messages = messages


def is_academic_reviewer(user: Any) -> bool:
    """Revisor académico activo con la titulación registrada (ADR 0025)."""
    return bool(
        user
        and user.is_authenticated
        and user.is_active
        and user.has_role(RoleCode.ACADEMIC_REVIEWER)
        and ReviewerProfile.objects.filter(user=user).exists()
    )


def published_version(unit: Any) -> Any:
    """Fila del modelo de lectura con la versión publicada (None si no hay ninguna)."""
    return handler_for(unit).published_model.objects.filter(pk=unit.pk).first()


def review_blockers(unit: Any, user: Any, published: Any = None) -> list[str]:
    """Motivos por los que ``user`` no puede revisar ahora ``unit`` (vacío si puede)."""
    if not is_academic_reviewer(user):
        return [_("Only academic reviewers with a registered qualification can review content.")]
    published = published if published is not None else published_version(unit)
    if published is None:
        return [_("Only published content is reviewed.")]
    if published.is_fictitious:
        return [_("Fictitious data is not reviewed.")]
    if user.pk in published.prepared_by:
        return [_("The academic review must be done by someone who did not prepare this version.")]
    return []


@transaction.atomic
def record_review(
    unit: Any,
    reviewer: Any,
    decision: str,
    aspects: Iterable[str] = (),
    observations: str = "",
    corrections: str = "",
) -> AcademicReview:
    """Registra la revisión de la versión publicada de ``unit`` y actualiza su estado."""
    handler = handler_for(unit)
    published = handler.published_model.objects.select_for_update().filter(pk=unit.pk).first()
    aspects = sorted(set(aspects))
    observations, corrections = observations.strip(), corrections.strip()
    errors = review_blockers(unit, reviewer, published)
    if not errors:
        if decision not in ReviewDecision.values:
            errors.append(_("Unknown review decision."))
        if not set(aspects) <= set(ReviewAspect.values):
            errors.append(_("Unknown review aspect."))
        if decision != ReviewDecision.APPROVED and not observations:
            errors.append(_("Write the observations."))
        if decision == ReviewDecision.CHANGES_REQUESTED and not aspects:
            errors.append(_("Indicate which aspects need correction."))
    if errors:
        raise ReviewError(errors)
    review = AcademicReview.objects.create(
        entity_type=handler.entity_type,
        entity_id=unit.pk,
        version=published.version,
        entity_repr=str(unit)[:255],
        reviewer=reviewer,
        decision=decision,
        aspects=aspects,
        observations=observations,
        corrections=corrections,
    )
    status, reviewed_at = status_for(
        handler.entity_type, unit.pk, published.version, published.is_fictitious
    )
    published.academic_status, published.academic_reviewed_at = status, reviewed_at
    published.save(update_fields=["academic_status", "academic_reviewed_at"])
    audit.record(
        reviewer,
        AuditAction.ACADEMIC_REVIEW,
        unit,
        changes={"version": published.version, "decision": decision, "aspects": aspects},
    )
    return review


def history(unit: Any) -> QuerySet[AcademicReview]:
    """Todas las revisiones de una unidad (todas sus versiones), de la más reciente atrás."""
    return AcademicReview.objects.filter(
        entity_type=handler_for(unit).entity_type, entity_id=unit.pk
    ).select_related("reviewer")
