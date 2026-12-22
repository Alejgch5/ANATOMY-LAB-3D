"""Mundo FICTICIO para las pruebas del laboratorio de evaluación (nada es anatomía real).

Estructuras repartidas por regiones distintas para comprobar las reglas de los distractores:
las de relación tienen que ser de otra región (ni la misma, ni un antepasado, ni una
subregión) y no pueden ser respuestas correctas ni parientes de ellas.
"""

from dataclasses import dataclass, field

from apps.anatomy.models import (
    AnatomicalStructure,
    StructureHierarchy,
    StructureName,
    StructureRegion,
)
from apps.assets.choices import AssetStatus, MappingStatus, ProvenanceStatus
from apps.assets.models import AnatomicalAsset, AssetFile, AssetStructureMapping
from tests.anatomy.factories import make_relationship, make_structure, publish
from tests.assets.factories import make_provenance

# Clave, tipo, sistema y región (None = sin región).
STRUCTURES = (
    ("nerve_arm", "NERVE", "peripheral-nervous", "arm"),
    ("nerve_arm_branch", "NERVE", "peripheral-nervous", "arm"),
    ("nerve_forearm", "NERVE", "peripheral-nervous", "forearm"),
    ("nerve_hand", "NERVE", "peripheral-nervous", "hand"),
    ("nerve_thigh", "NERVE", "peripheral-nervous", "thigh"),
    ("nerve_leg", "NERVE", "peripheral-nervous", "leg"),
    ("nerve_head", "NERVE", "peripheral-nervous", "head"),
    ("nerve_limb", "NERVE", "peripheral-nervous", "upper-limb"),
    ("nerve_nowhere", "NERVE", "peripheral-nervous", None),
    ("muscle_arm", "MUSCLE", "muscular", "arm"),
    ("muscle_arm_b", "MUSCLE", "muscular", "arm"),
    ("muscle_forearm", "MUSCLE", "muscular", "forearm"),
    ("muscle_thigh", "MUSCLE", "muscular", "thigh"),
    ("muscle_leg", "MUSCLE", "muscular", "leg"),
    ("muscle_head", "MUSCLE", "muscular", "head"),
    ("bone_arm", "BONE", "skeletal", "arm"),
    ("bone_forearm", "BONE", "skeletal", "forearm"),
    ("bone_thigh", "BONE", "skeletal", "thigh"),
    ("bone_leg", "BONE", "skeletal", "leg"),
    ("bone_head", "BONE", "skeletal", "head"),
    ("organ", "ORGAN", "digestive", "abdomen"),
    ("organ_part", "ORGAN", "digestive", "abdomen"),
)

# Origen, tipo y destino.
RELATIONSHIPS = (
    ("nerve_arm", "INNERVATES", "muscle_arm"),
    ("nerve_arm_branch", "BRANCH_OF", "nerve_arm"),
    ("nerve_arm", "BRANCH_OF", "nerve_limb"),
    ("nerve_forearm", "INNERVATES", "muscle_forearm"),
    ("nerve_hand", "INNERVATES", "muscle_forearm"),
    ("nerve_thigh", "INNERVATES", "muscle_thigh"),
    ("nerve_leg", "INNERVATES", "muscle_leg"),
    ("nerve_head", "INNERVATES", "muscle_head"),
    ("bone_arm", "ARTICULATES_WITH", "bone_forearm"),
    ("bone_thigh", "ARTICULATES_WITH", "bone_leg"),
    ("muscle_arm", "ORIGINATES_FROM", "bone_arm"),
)

# Nodos del modelo 3D: los músculos, los huesos y la parte del órgano (el órgano no tiene nodo
# propio, pero sí su parte).
MODELLED = (
    "muscle_arm",
    "muscle_arm_b",
    "muscle_forearm",
    "muscle_thigh",
    "muscle_leg",
    "muscle_head",
    "bone_arm",
    "bone_forearm",
    "bone_thigh",
    "bone_leg",
    "bone_head",
    "organ_part",
)


@dataclass
class Lab:
    structures: dict[str, AnatomicalStructure]
    model: AnatomicalAsset
    relationships: dict[tuple[str, str, str], object] = field(default_factory=dict)

    def __getitem__(self, key: str) -> AnatomicalStructure:
        return self.structures[key]

    def id(self, key: str) -> str:
        return str(self.structures[key].pk)


def make_lab(editor, reviewer) -> Lab:
    structures: dict[str, AnatomicalStructure] = {}
    for key, kind, system, region in STRUCTURES:
        structure = make_structure(key, structure_type=kind, system=system)
        if region:
            StructureRegion.objects.create(structure=structure, region_id=region, is_primary=True)
        structures[key] = structure
    StructureHierarchy.objects.create(parent=structures["organ"], child=structures["organ_part"])
    StructureName.objects.create(
        structure=structures["muscle_arm"],
        language="es",
        name_type="SYNONYM",
        text="[FICTICIO] Músculo del brazo",
    )
    StructureName.objects.create(
        structure=structures["muscle_arm"],
        language="es",
        name_type="OBSOLETE",
        text="[FICTICIO] Nombre antiguo",
    )
    for key in structures:
        structures[key] = publish(structures[key], editor, reviewer)
    relationships = {}
    for source, kind, target in RELATIONSHIPS:
        relationship = make_relationship(structures[source], structures[target], kind)
        relationships[(source, kind, target)] = publish(relationship, editor, reviewer)
    model = AnatomicalAsset.objects.create(
        title="[FICTICIO] Modelo del laboratorio",
        region_id="upper-limb",
        provenance=make_provenance(status=ProvenanceStatus.APPROVED),
        status=AssetStatus.APPROVED,
        is_fictitious=True,
    )
    AssetFile.objects.create(asset=model, storage_key="ficticio/laboratorio.glb", size_bytes=1024)
    for key in MODELLED:
        AssetStructureMapping.objects.create(
            asset=model,
            node_name=f"nodo_{key}",
            structure=structures[key],
            status=MappingStatus.VERIFIED,
        )
    return Lab(structures=structures, model=model, relationships=relationships)
