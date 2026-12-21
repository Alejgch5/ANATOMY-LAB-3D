"""Actividades didácticas FICTICIAS para las pruebas (nada es contenido anatómico real)."""

from dataclasses import dataclass
from itertools import count
from typing import Any

from apps.accounts.models import User
from apps.anatomy.models import AnatomicalStructure
from apps.assets.choices import AssetStatus, AssetType, MappingStatus, ProvenanceStatus
from apps.assets.models import AnatomicalAsset, AssetFile, AssetStructureMapping
from apps.learning.models import (
    ClinicalCase,
    ClinicalQuestion,
    DissectionGuide,
    DissectionStep,
    GuidedTour,
    LearningCitation,
    LearningItem,
    LearningItemStructure,
    Lesson,
    LessonSection,
    TourStop,
)
from apps.references.models import BibliographicSource
from tests.anatomy.factories import make_source, make_structure, publish
from tests.assets.factories import make_provenance

_sequence = count(1)


@dataclass
class World:
    """Contenido publicado sobre el que se construyen las actividades."""

    skin: AnatomicalStructure
    muscle: AnatomicalStructure
    nerve: AnatomicalStructure
    bone: AnatomicalStructure  # publicada, pero sin nodo en el modelo 3D
    model: AnatomicalAsset
    image: AnatomicalAsset
    source: BibliographicSource


def make_world(editor: User, reviewer: User) -> World:
    structures = {
        name: publish(make_structure(name), editor, reviewer)
        for name in ("Piel", "Músculo", "Nervio", "Hueso")
    }
    provenance = make_provenance(status=ProvenanceStatus.APPROVED)
    model = AnatomicalAsset.objects.create(
        title="[FICTICIO] Modelo de prueba",
        region_id="upper-limb",
        provenance=provenance,
        status=AssetStatus.APPROVED,
        is_fictitious=True,
    )
    AssetFile.objects.create(asset=model, storage_key="ficticio/modelo-high.glb", size_bytes=1024)
    for name in ("Piel", "Músculo", "Nervio"):
        AssetStructureMapping.objects.create(
            asset=model,
            node_name=f"nodo_{name}",
            structure=structures[name],
            status=MappingStatus.VERIFIED,
        )
    image = AnatomicalAsset.objects.create(
        title="[FICTICIO] Esquema de prueba",
        asset_type=AssetType.IMAGE,
        region_id="arm",
        provenance=provenance,
        status=AssetStatus.APPROVED,
        alt_text_es="[FICTICIO] Esquema de prueba",
        caption_es="[FICTICIO] Pie de prueba",
        is_fictitious=True,
    )
    AssetFile.objects.create(
        asset=image, storage_key="ficticio/esquema.png", file_format="PNG", size_bytes=2048
    )
    return World(
        skin=structures["Piel"],
        muscle=structures["Músculo"],
        nerve=structures["Nervio"],
        bone=structures["Hueso"],
        model=model,
        image=image,
        source=make_source(),
    )


def _base(model: type[LearningItem], world: World, key: list, **fields: Any) -> Any:
    number = next(_sequence)
    data = {
        "slug": f"actividad-ficticia-{number}",
        "title_es": f"[FICTICIO] Actividad de prueba {number}",
        "title_en": f"[FICTITIOUS] Test activity {number}",
        "summary_es": "[FICTICIO] Resumen de prueba del brazo.",
        "region_id": "arm",
        "asset": world.model,
        "is_fictitious": True,
    }
    data.update(fields)
    item = model.objects.create(**data)
    for order, structure in enumerate(key):
        LearningItemStructure.objects.create(item=item, structure=structure, order=order)
    LearningCitation.objects.create(item=item, source=world.source, locator="pp. 1-2")
    return item


def make_lesson(world: World, **fields: Any) -> Lesson:
    lesson = _base(Lesson, world, [world.muscle], **fields)
    LessonSection.objects.create(
        lesson=lesson,
        order=1,
        heading_es="[FICTICIO] Primera sección",
        body_es="Párrafo ficticio.",
        scene={"view": "ANTERIOR", "select": [str(world.muscle.pk)]},
    )
    LessonSection.objects.create(
        lesson=lesson,
        order=2,
        heading_es="[FICTICIO] Segunda sección",
        body_es="Otro párrafo ficticio.",
        image=world.image,
    )
    return lesson


def make_tour(world: World, **fields: Any) -> GuidedTour:
    tour = _base(GuidedTour, world, [world.nerve], **fields)
    TourStop.objects.create(tour=tour, order=1, structure=world.nerve, body_es="Origen ficticio.")
    TourStop.objects.create(
        tour=tour,
        order=2,
        structure=world.muscle,
        title_es="[FICTICIO] Músculo inervado",
        body_es="Destino ficticio.",
        scene={"view": "LEFT"},
    )
    return tour


def make_dissection(world: World, **fields: Any) -> DissectionGuide:
    guide = _base(DissectionGuide, world, [world.muscle], **fields)
    first = DissectionStep.objects.create(
        guide=guide, order=1, title_es="[FICTICIO] Retirar la piel", instructions_es="Paso 1."
    )
    first.remove.add(world.skin)
    second = DissectionStep.objects.create(
        guide=guide,
        order=2,
        title_es="[FICTICIO] Identificar el músculo",
        instructions_es="Paso 2.",
        scene={"view": "ANTERIOR"},
    )
    second.identify.add(world.muscle, world.nerve)
    return guide


def make_case(world: World, **fields: Any) -> ClinicalCase:
    """Caso clínico FICTICIO: dos preguntas, una sobre el nervio y otra sin estructura."""
    defaults = {
        "presentation_es": "[FICTICIO] Paciente ficticio con debilidad del músculo de ejemplo.",
        "presentation_en": "[FICTITIOUS] Fictitious patient with weakness of the example muscle.",
        "asset": None,
    }
    case = _base(ClinicalCase, world, [world.nerve, world.muscle], **{**defaults, **fields})
    ClinicalQuestion.objects.create(
        case=case,
        order=1,
        prompt_es="[FICTICIO] ¿Qué estructura está lesionada?",
        option_a_es="[FICTICIO] El nervio de ejemplo",
        option_b_es="[FICTICIO] El hueso de ejemplo",
        option_c_es="[FICTICIO] La piel de ejemplo",
        correct_option="a",
        explanation_es="[FICTICIO] El nervio de ejemplo inerva el músculo débil.",
        structure=world.nerve,
    )
    ClinicalQuestion.objects.create(
        case=case,
        order=2,
        prompt_es="[FICTICIO] ¿Qué prueba pedirías?",
        option_a_es="[FICTICIO] Prueba A",
        option_b_es="[FICTICIO] Prueba B",
        option_c_es="[FICTICIO] Prueba C",
        option_d_es="[FICTICIO] Prueba D",
        correct_option="d",
        explanation_es="[FICTICIO] Explicación de prueba.",
    )
    return case
