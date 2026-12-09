"""Reglas del modelo anatómico que dependen del código.

Los tipos de relación están en la tabla ``relationship_types`` (etiquetas, inversos,
categoría), pero su comportamiento (simetría, calificadores, tipos de estructura
admitidos) se define aquí y se prueba. Las reglas de dominio son una **propuesta**
pendiente de confirmación por el revisor anatómico (docs/ANATOMY_DATA_MODEL.md).
"""

from django.utils.translation import gettext as _

from .choices import AnatomicalLayer as Layer
from .choices import RelationshipModality as Modality
from .choices import StructureType as T

# --- Tipos de relación ------------------------------------------------------------------
INNERVATES = "INNERVATES"
SUPPLIES = "SUPPLIES"
DRAINS_TO = "DRAINS_TO"
ORIGINATES_FROM = "ORIGINATES_FROM"
INSERTS_INTO = "INSERTS_INTO"
ATTACHED_TO = "ATTACHED_TO"
BRANCH_OF = "BRANCH_OF"
CONTINUES_AS = "CONTINUES_AS"
ARTICULATES_WITH = "ARTICULATES_WITH"
ANASTOMOSES_WITH = "ANASTOMOSES_WITH"
LOCATED_IN = "LOCATED_IN"
PASSES_THROUGH = "PASSES_THROUGH"
ADJACENT_TO = "ADJACENT_TO"
SUPERFICIAL_TO = "SUPERFICIAL_TO"
MEDIAL_TO = "MEDIAL_TO"
ANTERIOR_TO = "ANTERIOR_TO"

SYMMETRIC_RELATIONSHIP_TYPES = frozenset({ARTICULATES_WITH, ADJACENT_TO, ANASTOMOSES_WITH})

ALLOWED_MODALITIES: dict[str, frozenset[str]] = {
    INNERVATES: frozenset(
        {Modality.MOTOR, Modality.SENSORY, Modality.SYMPATHETIC, Modality.PARASYMPATHETIC}
    ),
    DRAINS_TO: frozenset({Modality.VENOUS, Modality.LYMPHATIC}),
}

NEURAL_TYPES = frozenset({T.NERVE, T.PLEXUS, T.GANGLION})
VASCULAR_TYPES = frozenset({T.ARTERY, T.VEIN, T.VESSEL})
SKELETAL_TYPES = frozenset({T.BONE, T.CARTILAGE})

# Tipos de estructura admitidos como origen o destino (None = cualquiera).
SOURCE_TYPES: dict[str, frozenset[str]] = {
    INNERVATES: NEURAL_TYPES,
    SUPPLIES: frozenset({T.ARTERY, T.VESSEL}),
    ARTICULATES_WITH: SKELETAL_TYPES,
}
TARGET_TYPES: dict[str, frozenset[str]] = {
    DRAINS_TO: frozenset({T.VEIN, T.VESSEL, T.LYMPH_NODE}),
    ARTICULATES_WITH: SKELETAL_TYPES,
}
# Origen y destino deben pertenecer a la misma familia.
SAME_FAMILY_TYPES = frozenset({BRANCH_OF, CONTINUES_AS, ANASTOMOSES_WITH})
FAMILIES = (NEURAL_TYPES, VASCULAR_TYPES)


def _family(structure_type: str) -> frozenset[str] | None:
    return next((family for family in FAMILIES if structure_type in family), None)


def relationship_errors(
    type_code: str, source_type: str, target_type: str, modality: str
) -> dict[str, str]:
    """Errores de una relación según su tipo (vacío si es válida)."""
    errors: dict[str, str] = {}
    allowed = ALLOWED_MODALITIES.get(type_code, frozenset())
    if modality and modality not in allowed:
        errors["modality"] = _("This qualifier does not apply to this type of relationship.")
    sources = SOURCE_TYPES.get(type_code)
    if sources is not None and source_type not in sources:
        errors["source"] = _("This type of structure cannot be the origin of this relationship.")
    targets = TARGET_TYPES.get(type_code)
    if targets is not None and target_type not in targets:
        errors["target"] = _("This type of structure cannot be the target of this relationship.")
    if type_code in SAME_FAMILY_TYPES:
        family = _family(source_type)
        if family is None or target_type not in family:
            errors["target"] = _(
                "Both structures must belong to the same family (nerves or vessels)."
            )
    return errors


# --- Tipos de estructura ------------------------------------------------------------------
DEFAULT_LAYER_BY_TYPE: dict[str, str] = {
    T.MUSCLE: Layer.MUSCLES,
    T.TENDON: Layer.TENDONS,
    T.LIGAMENT: Layer.LIGAMENTS,
    T.BONE: Layer.BONES,
    T.JOINT: Layer.JOINTS,
    T.NERVE: Layer.NERVES,
    T.PLEXUS: Layer.NERVES,
    T.GANGLION: Layer.NERVES,
    T.ARTERY: Layer.ARTERIES,
    T.VEIN: Layer.VEINS,
    T.LYMPH_NODE: Layer.LYMPHATIC,
    T.ORGAN: Layer.ORGANS,
    T.GLAND: Layer.ORGANS,
    T.FASCIA: Layer.FASCIA,
}

# Tabla de detalle propia de cada tipo (atributos que no son relaciones).
DETAIL_KIND_BY_TYPE: dict[str, str] = {
    T.MUSCLE: "muscle",
    T.NERVE: "nerve",
    T.PLEXUS: "nerve",
    T.BONE: "bone",
    T.JOINT: "joint",
    T.ARTERY: "vessel",
    T.VEIN: "vessel",
    T.VESSEL: "vessel",
    T.ORGAN: "organ",
    T.GLAND: "organ",
    T.LIGAMENT: "ligament",
}
