"""Requisitos para enviar a revisión y publicar una actividad (ADR 0029).

Como en el contenido anatómico, son deliberadamente mínimos: comprueban que la actividad
está completa y es coherente con el contenido publicado. El criterio anatómico, incluido el
orden de una disección, lo aporta la revisión humana (ADR 0025).
"""

from typing import Any

from django.utils.translation import gettext as _

from apps.anatomy.services.validation import citation_errors
from apps.assets.choices import AssetStatus, AssetType, MappingStatus
from apps.assets.models import AnatomicalAsset, AssetStructureMapping

from .choices import LearningKind
from .models import OPTION_LETTERS, ClinicalCase, DissectionGuide, GuidedTour, LearningItem, Lesson
from .scenes import scene_shape_errors, scene_structure_ids


def asset_structure_ids(asset: AnatomicalAsset | None) -> set[str]:
    """Estructuras seleccionables en el visor: nodos verificados de estructuras publicadas."""
    if asset is None:
        return set()
    return {
        str(value)
        for value in AssetStructureMapping.objects.filter(
            asset=asset, status=MappingStatus.VERIFIED, structure__is_live=True
        ).values_list("structure_id", flat=True)
    }


def _structure_errors(structures: list[Any], item: LearningItem, label: str) -> list[str]:
    errors = []
    prefix = f"{label}: "
    for structure in structures:
        if not structure.is_live:
            errors.append(
                prefix + _("the structure “%(name)s” is not published.") % {"name": structure}
            )
        if structure.is_fictitious and not item.is_fictitious:
            errors.append(
                prefix
                + _("real content cannot use the fictitious structure “%(name)s”.")
                % {"name": structure}
            )
    return errors


def _asset_errors(asset: AnatomicalAsset, expected: str, item: LearningItem, label: str) -> list:
    prefix = f"{label}: "
    if asset.asset_type != expected:
        return [prefix + _("“%(title)s” is not of the expected type.") % {"title": asset.title}]
    errors = []
    if asset.status != AssetStatus.APPROVED:
        errors.append(prefix + _("“%(title)s” is not approved.") % {"title": asset.title})
    if asset.is_fictitious and not item.is_fictitious:
        errors.append(
            prefix
            + _("real content cannot use the fictitious asset “%(title)s”.")
            % {"title": asset.title}
        )
    return errors


def _scene_errors(scene: Any, label: str, item: LearningItem, asset_ids: set[str]) -> list[str]:
    if scene is None:
        return []
    errors = [f"{label}: {error}" for error in scene_shape_errors(scene)]
    if errors:
        return errors
    if item.asset_id is None:
        return [f"{label}: " + _("a 3D scene needs the 3D model of the activity.")]
    if scene_structure_ids(scene) - asset_ids:
        return [f"{label}: " + _("the scene mentions structures that are not in the 3D model.")]
    return []


def _common_errors(item: LearningItem) -> list[str]:
    errors = []
    if not item.title_es.strip():
        errors.append(_("Write the title in Spanish."))
    if not item.summary_es.strip():
        errors.append(_("Write the summary in Spanish."))
    structures = [link.structure for link in item.structure_links.select_related("structure")]
    if not structures:
        errors.append(_("Add at least one key structure."))
    errors.extend(_structure_errors(structures, item, _("Key structures")))
    if item.asset is None:
        if item.kind in (LearningKind.TOUR, LearningKind.DISSECTION):
            errors.append(_("Choose the 3D model of the activity."))
    else:
        errors.extend(_asset_errors(item.asset, AssetType.MODEL_3D, item, _("3D model")))
    errors.extend(
        citation_errors(list(item.citations.select_related("source")), item.is_fictitious)
    )
    return errors


def _lesson_errors(lesson: Lesson, asset_ids: set[str]) -> list[str]:
    sections = list(lesson.sections.select_related("image"))
    if not sections:
        return [_("Add at least one section.")]
    errors = []
    for number, section in enumerate(sections, start=1):
        label = _("Section %(number)d") % {"number": number}
        if not section.heading_es.strip() or not section.body_es.strip():
            errors.append(f"{label}: " + _("write the heading and the text in Spanish."))
        errors.extend(_scene_errors(section.scene, label, lesson, asset_ids))
        if section.image is not None:
            errors.extend(_asset_errors(section.image, AssetType.IMAGE, lesson, label))
    return errors


def _tour_errors(tour: GuidedTour, asset_ids: set[str]) -> list[str]:
    stops = list(tour.stops.select_related("structure"))
    if len(stops) < 2:
        return [_("A guided tour needs at least two stops.")]
    errors = []
    for number, stop in enumerate(stops, start=1):
        label = _("Stop %(number)d") % {"number": number}
        if not stop.body_es.strip():
            errors.append(f"{label}: " + _("write the text in Spanish."))
        errors.extend(_structure_errors([stop.structure], tour, label))
        if tour.asset_id and str(stop.structure_id) not in asset_ids:
            errors.append(f"{label}: " + _("the structure is not in the 3D model."))
        errors.extend(_scene_errors(stop.scene, label, tour, asset_ids))
    return errors


def _dissection_errors(guide: DissectionGuide, asset_ids: set[str]) -> list[str]:
    steps = list(guide.steps.prefetch_related("remove", "identify"))
    if not steps:
        return [_("Add at least one step.")]
    errors = []
    removed: set = set()
    for number, step in enumerate(steps, start=1):
        label = _("Step %(number)d") % {"number": number}
        remove = list(step.remove.all())
        identify = list(step.identify.all())
        if not step.title_es.strip() or not step.instructions_es.strip():
            errors.append(f"{label}: " + _("write the title and the instructions in Spanish."))
        if not remove and not identify:
            errors.append(f"{label}: " + _("choose structures to remove or to identify."))
        errors.extend(_structure_errors(remove + identify, guide, label))
        if guide.asset_id and {str(s.pk) for s in remove + identify} - asset_ids:
            errors.append(f"{label}: " + _("some structures are not in the 3D model."))
        for structure in remove:
            if structure.pk in removed:
                errors.append(
                    f"{label}: "
                    + _("“%(name)s” was already removed in an earlier step.") % {"name": structure}
                )
        removed_now = removed | {structure.pk for structure in remove}
        for structure in identify:
            if structure.pk in removed_now:
                errors.append(
                    f"{label}: "
                    + _("“%(name)s” cannot be identified once removed.") % {"name": structure}
                )
        errors.extend(_scene_errors(step.scene, label, guide, asset_ids))
        removed = removed_now
    return errors


MIN_OPTIONS = 3


def _case_errors(case: ClinicalCase, asset_ids: set[str]) -> list[str]:
    errors = []
    if not case.presentation_es.strip():
        errors.append(_("Write the clinical presentation in Spanish."))
    questions = list(case.questions.select_related("structure"))
    if not questions:
        return [*errors, _("Add at least one question.")]
    for number, question in enumerate(questions, start=1):
        label = _("Question %(number)d") % {"number": number}
        if not question.prompt_es.strip() or not question.explanation_es.strip():
            errors.append(f"{label}: " + _("write the question and the explanation in Spanish."))
        filled = question.filled_options()
        if len(filled) < MIN_OPTIONS or filled != list(OPTION_LETTERS[: len(filled)]):
            errors.append(
                f"{label}: " + _("write at least three options in Spanish, from A onwards.")
            )
        elif question.correct_option not in filled:
            errors.append(f"{label}: " + _("the correct option has no text."))
        if question.structure is not None:
            errors.extend(_structure_errors([question.structure], case, label))
    return errors


KIND_ERRORS = {
    LearningKind.LESSON: _lesson_errors,
    LearningKind.TOUR: _tour_errors,
    LearningKind.DISSECTION: _dissection_errors,
    LearningKind.CASE: _case_errors,
}


def submission_errors(item: LearningItem) -> list[str]:
    """Motivos por los que la actividad no puede enviarse a revisión ni publicarse."""
    asset_ids = asset_structure_ids(item.asset)
    return _common_errors(item) + KIND_ERRORS[item.kind](item, asset_ids)
