"""Instantáneas de las actividades publicadas (content_versions y published_learning_items).

Cada instantánea es autosuficiente: guarda los nombres de las estructuras publicados en ese
momento y, en cada paso, la **escena efectiva** que aplica el visor (ADR 0030):

- lección: la escena de la sección, tal cual;
- recorrido: la estructura de la parada queda seleccionada y encuadrada;
- disección: las estructuras retiradas se acumulan de un paso al siguiente; las que hay que
  identificar quedan seleccionadas y encuadradas.

Un caso clínico no tiene pasos: guarda su presentación y sus preguntas, con la respuesta y la
explicación, que la API pública no muestra (se revelan al resolverlo; ADR 0040).
"""

from typing import Any

from apps.anatomy.models import PublishedStructure
from apps.anatomy.services.snapshots import bilingual, source_reference

from .choices import LearningKind
from .models import ClinicalCase, DissectionGuide, GuidedTour, LearningItem, Lesson
from .scenes import normalize_scene


def structure_refs(ids: list[Any]) -> list[dict[str, Any]]:
    """Referencias {id, code, name} de estructuras publicadas, en el orden recibido."""
    wanted = [str(value) for value in dict.fromkeys(ids)]
    published = {
        str(row.structure_id): row
        for row in PublishedStructure.objects.filter(structure_id__in=wanted)
    }
    return [
        {
            "id": key,
            "code": published[key].code,
            "name": {"es": published[key].name_es, "en": published[key].name_en},
        }
        for key in wanted
        if key in published
    ]


def _lines(text: str) -> list[str]:
    return [line.strip() for line in text.splitlines() if line.strip()]


def _image(asset: Any) -> dict[str, Any] | None:
    if asset is None:
        return None
    provenance = asset.provenance
    return {
        "id": str(asset.id),
        "title": asset.title,
        "alt_text": bilingual(asset, "alt_text"),
        "caption": bilingual(asset, "caption"),
        "files": [
            {
                "lod": file.lod,
                "format": file.file_format,
                "storage_key": file.storage_key,
                "size_bytes": file.size_bytes,
            }
            for file in asset.files.all()
        ],
        "attribution": {
            "license": provenance.license_label,
            "license_url": provenance.license_url,
            "attribution": provenance.attribution_text,
        },
        "is_fictitious": asset.is_fictitious,
    }


def _merge_ids(*groups: list[str]) -> list[str]:
    return list(dict.fromkeys(value for group in groups for value in group))


def _lesson(lesson: Lesson) -> dict[str, Any]:
    sections = lesson.sections.select_related("image__provenance").prefetch_related("image__files")
    return {
        "objectives": {"es": _lines(lesson.objectives_es), "en": _lines(lesson.objectives_en)},
        "steps": [
            {
                "title": bilingual(section, "heading"),
                "body": bilingual(section, "body"),
                "scene": normalize_scene(section.scene),
                "image": _image(section.image),
            }
            for section in sections
        ],
    }


def _tour(tour: GuidedTour) -> dict[str, Any]:
    steps = []
    for stop in tour.stops.select_related("structure"):
        structure_id = str(stop.structure_id)
        scene = normalize_scene(stop.scene) or {}
        scene["select"] = _merge_ids([structure_id], scene.get("select", []))
        scene["focus"] = scene.get("focus") or [structure_id]
        steps.append(
            {
                "title": bilingual(stop, "title"),
                "body": bilingual(stop, "body"),
                "structure": (structure_refs([structure_id]) or [None])[0],
                "scene": scene,
            }
        )
    return {"steps": steps}


def _dissection(guide: DissectionGuide) -> dict[str, Any]:
    steps = []
    removed: list[str] = []
    for step in guide.steps.prefetch_related("remove", "identify"):
        remove = [str(structure.pk) for structure in step.remove.all()]
        identify = [str(structure.pk) for structure in step.identify.all()]
        removed = _merge_ids(removed, remove)
        scene = normalize_scene(step.scene) or {}
        scene["hide"] = _merge_ids(removed, scene.get("hide", []))
        if identify:
            scene["select"] = identify
        scene["focus"] = scene.get("focus") or identify or remove
        steps.append(
            {
                "title": bilingual(step, "title"),
                "body": bilingual(step, "instructions"),
                "remove": structure_refs(remove),
                "identify": structure_refs(identify),
                "scene": scene,
            }
        )
    return {"steps": steps}


def _case(case: ClinicalCase) -> dict[str, Any]:
    questions = []
    for question in case.questions.all():
        structure = structure_refs([question.structure_id]) if question.structure_id else []
        questions.append(
            {
                "prompt": bilingual(question, "prompt"),
                "options": [
                    {"id": letter, "text": bilingual(question, f"option_{letter}")}
                    for letter in question.filled_options()
                ],
                "answer": question.correct_option,
                "explanation": bilingual(question, "explanation"),
                "structure": structure[0] if structure else None,
            }
        )
    return {
        "presentation": bilingual(case, "presentation"),
        "steps": [],
        "questions": questions,
    }


KIND_SNAPSHOTS = {
    LearningKind.LESSON: _lesson,
    LearningKind.TOUR: _tour,
    LearningKind.DISSECTION: _dissection,
    LearningKind.CASE: _case,
}


def item_snapshot(item: LearningItem, version: int) -> dict[str, Any]:
    region = item.region
    asset = item.asset
    key_structures = [str(link.structure_id) for link in item.structure_links.all()]
    citations = item.citations.select_related("source")
    return {
        "id": str(item.id),
        "kind": item.kind,
        "slug": item.slug,
        "version": version,
        "title": bilingual(item, "title"),
        "summary": bilingual(item, "summary"),
        "level": item.level,
        "estimated_minutes": item.estimated_minutes,
        "access": item.access,
        "region": {"code": region.code, "name": bilingual(region, "name")} if region else None,
        "asset": {"id": str(asset.id), "title": asset.title} if asset else None,
        "structures": structure_refs(key_structures),
        "citations": [
            {**(source_reference(citation.source) or {}), "locator": citation.locator}
            for citation in citations
        ],
        "is_fictitious": item.is_fictitious,
        **KIND_SNAPSHOTS[item.kind](item),
    }
