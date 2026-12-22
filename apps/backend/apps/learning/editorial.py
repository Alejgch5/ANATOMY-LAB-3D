"""Lecciones, recorridos, disecciones y casos clínicos en el flujo editorial común
(ADR 0012, ADR 0029 y ADR 0040).

Reutilizan las transiciones, el principio de cuatro ojos, las instantáneas en
``content_versions`` y la auditoría de ``apps.anatomy.services.editorial``.
"""

from apps.anatomy.choices import VersionedEntityType
from apps.anatomy.services.editorial import HANDLERS, UnitHandler

from . import projection, snapshots, validation
from .models import ClinicalCase, DissectionGuide, GuidedTour, Lesson, PublishedLearningItem

for model, entity_type in (
    (Lesson, VersionedEntityType.LESSON),
    (GuidedTour, VersionedEntityType.TOUR),
    (DissectionGuide, VersionedEntityType.DISSECTION),
    (ClinicalCase, VersionedEntityType.CASE),
):
    HANDLERS[model] = UnitHandler(
        entity_type=entity_type,
        model=model,
        submission_errors=validation.submission_errors,
        snapshot=snapshots.item_snapshot,
        project=projection.project_item,
        unproject=projection.unproject_item,
        published_model=PublishedLearningItem,
    )
