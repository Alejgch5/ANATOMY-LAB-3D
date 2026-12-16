"""Curación de las estructuras de BodyParts3D 4.0 que no son del esqueleto (ADR 0037).

Es una PROPUESTA del proyecto, preparada con ayuda de IA y pendiente de revisión académica
(ADR 0025 y 0032). Reglas, sin afirmaciones que no estén en los datos:

- **Nombre inglés:** la etiqueta de FMA 5.1.0 del concepto (o el nombre de BodyParts3D si FMA
  no lo tiene). **Español:** la tabla ``body_names_es.json``, revisable.
- **Tipo, capa y sistemas:** los del grupo (``body.GROUPS``), afinados por el nombre
  (``TYPE_BY_NAME`` y ``EXTRA_SYSTEMS``): una cavidad es un espacio; un cartílago de la laringe,
  un cartílago del sistema respiratorio; los músculos de la laringe también son del respiratorio.
- **Regiones:** de las categorías IS-A de FMA que nombran la región («Muscle of forearm») y, en
  los órganos, de su nombre (``REGIONS_BY_NAME``). Los vasos sin región explícita no la tienen.
- **Descripción:** plantilla con el tipo, si es par o impar (por los lados de sus mallas), la
  región y el sistema.
"""

import re
from typing import Any

from ..fma.owl import Ontology
from .body import GROUPS, BodyNode, fma_ancestors

# (expresión sobre el nombre inglés, tipo) dentro de cada grupo; la primera que coincide decide.
TYPE_BY_NAME: dict[str, tuple[tuple[str, str], ...]] = {
    "SKIN": ((r"hair|eyebrow", "TISSUE"),),
    "HEART": ((r"^cavity of", "SPACE"),),
    "CNS": (
        (r"ventricle|aqueduct|central canal|foramen|fossa", "SPACE"),
        (r"tentorium", "MEMBRANE"),
        (
            r"commissure|fornix|corpus callosum|internal capsule|stria|brachium|optic tract|"
            r"optic chiasm|white matter",
            "TRACT",
        ),
        (r"caudate nucleus|putamen|globus pallidus|amygdala", "NUCLEUS"),
        (r"pineal", "GLAND"),
    ),
    "RESPIRATORY": (
        (r"cartilage", "CARTILAGE"),
        (r"membrane|conus elasticus", "MEMBRANE"),
        (r"ligament", "LIGAMENT"),
    ),
    "DIGESTIVE": (
        (r"gland|^pancreas$|parenchyma of pancreas", "GLAND"),
        (r"mesentery|mesocolon|mesoappendix", "MEMBRANE"),
    ),
    "SENSE": (
        (r"lacrimal gland", "GLAND"),
        (r"chamber", "SPACE"),
        (r"ligament|trochlea", "LIGAMENT"),
    ),
    "GENITAL": ((r"prostate|seminal vesicle", "GLAND"),),
    "NERVE": ((r"ganglion", "GANGLION"),),
    "MUSCLE": ((r"raphe|tendinous ring", "TENDON"),),
}

# Sistemas añadidos al del grupo, por el nombre inglés.
EXTRA_SYSTEMS: tuple[tuple[str, str], ...] = (
    (
        r"crico-arytenoid|thyro-arytenoid|\bvocalis\b|arytenoid$|aryepiglotticus|cricothyroid",
        "respiratory",
    ),
    (r"pharyn|palat|uvular|genioglossus|hyoglossus|styloglossus|pterygomandibular", "digestive"),
    (r"\brectus$|\boblique$|levator palpebrae|common tendinous ring", "sense-organs"),
    (r"pineal", "endocrine"),
    (r"external anal sphincter|puborectalis", "digestive"),
)

# Regiones por las categorías IS-A de FMA (de la más específica a la más general).
REGION_BY_LINEAGE: tuple[tuple[str, str], ...] = (
    ("hand", r"\bof hand\b"),
    ("wrist", r"\bof wrist\b"),
    ("forearm", r"\bof forearm\b"),
    ("arm", r"\bof arm\b"),
    ("shoulder", r"\bof shoulder\b|pectoral girdle"),
    ("foot", r"\bof foot\b"),
    ("leg", r"\bof leg\b"),
    ("thigh", r"\bof thigh\b"),
    ("hip", r"pelvic girdle|\bgluteal muscle\b"),
    ("perineum", r"perine"),
    ("neck", r"\bof neck\b"),
    ("face", r"\bof face\b|facial muscle"),
    ("back", r"\bof back\b|postvertebral|muscle of vertebral column"),
    ("thorax", r"\bof thorax\b"),
    ("abdomen", r"\bof abdomen\b"),
    ("pelvis", r"\bof pelvis\b"),
    ("upper-limb", r"\bof upper limb\b"),
    ("lower-limb", r"\bof lower limb\b"),
    ("head", r"\bof head\b"),
)

# Regiones de los órganos por su nombre inglés (grupo → reglas).
REGIONS_BY_NAME: dict[str, tuple[tuple[str, tuple[str, ...]], ...]] = {
    "HEART": ((r".", ("thorax",)),),
    "CNS": ((r"spinal cord", ("vertebral-column",)), (r".", ("head",))),
    "NERVE": ((r".", ("head",)),),
    "SENSE": ((r"external ear", ("head",)), (r".", ("face",))),
    "RESPIRATORY": (
        (r"nasal|alar", ("face",)),
        (r"trachea", ("neck", "thorax")),
        (r"bronch", ("thorax",)),
        (r".", ("neck",)),
    ),
    "DIGESTIVE": (
        (r"tooth|gingiva|^lip$|tongue|sublingual|submandibular", ("face",)),
        (r"esophagus", ("thorax",)),
        (r"rectum", ("pelvis",)),
        (r".", ("abdomen",)),
    ),
    "URINARY": (
        (r"kidney|ureter", ("abdomen",)),
        (r"bladder", ("pelvis",)),
        (r"urethra", ("pelvis", "perineum")),
    ),
    "GENITAL": (
        (r"prostate|seminal vesicle|deferent duct", ("pelvis",)),
        (r".", ("perineum",)),
    ),
    "ENDOCRINE": ((r"adrenal", ("abdomen",)), (r"pituitary", ("head",))),
    "LYMPHATIC": ((r"spleen", ("abdomen",)), (r"thymus", ("thorax",))),
}

TYPE_NOUN = {
    "MUSCLE": ("Músculo", "muscle"),
    "ARTERY": ("Arteria", "artery"),
    "VEIN": ("Vena", "vein"),
    "NERVE": ("Nervio", "nerve"),
    "ORGAN": ("Estructura", "structure"),
    "GLAND": ("Glándula", "gland"),
    "LIGAMENT": ("Ligamento", "ligament"),
    "TENDON": ("Tendón", "tendon"),
    "FASCIA": ("Fascia", "fascia"),
    "CARTILAGE": ("Cartílago", "cartilage"),
    "SPACE": ("Espacio", "space"),
    "MEMBRANE": ("Membrana", "membrane"),
    "TRACT": ("Haz de sustancia blanca", "white matter structure"),
    "NUCLEUS": ("Núcleo", "nucleus"),
    "GANGLION": ("Ganglio", "ganglion"),
    "TISSUE": ("Formación", "structure"),
    # Tipos de lo que BodyParts3D no tenía (Z-Anatomy, ADR 0038).
    "BONE": ("Hueso", "bone"),
    "PLEXUS": ("Plexo nervioso", "nerve plexus"),
    "LYMPH_NODE": ("Nódulo linfático", "lymph node"),
    "VESSEL": ("Vaso", "vessel"),
    "JOINT": ("Articulación", "joint"),
    "COMPARTMENT": ("Compartimento", "compartment"),
}
SET_NOUN = {
    "MUSCLE": ("músculos", "muscles"),
    "ARTERY": ("arterias", "arteries"),
    "VEIN": ("venas", "veins"),
}
REGION_PHRASE = {
    "head": ("de la cabeza", "of the head"),
    "skull": ("del cráneo", "of the skull"),
    "face": ("de la cara", "of the face"),
    "neck": ("del cuello", "of the neck"),
    "back": ("del dorso", "of the back"),
    "vertebral-column": ("de la columna vertebral", "of the vertebral column"),
    "thorax": ("del tórax", "of the thorax"),
    "abdomen": ("del abdomen", "of the abdomen"),
    "pelvis": ("de la pelvis", "of the pelvis"),
    "perineum": ("del periné", "of the perineum"),
    "upper-limb": ("del miembro superior", "of the upper limb"),
    "shoulder": ("del hombro", "of the shoulder"),
    "arm": ("del brazo", "of the arm"),
    "forearm": ("del antebrazo", "of the forearm"),
    "wrist": ("de la muñeca", "of the wrist"),
    "hand": ("de la mano", "of the hand"),
    "lower-limb": ("del miembro inferior", "of the lower limb"),
    "hip": ("de la cadera", "of the hip"),
    "thigh": ("del muslo", "of the thigh"),
    "knee": ("de la rodilla", "of the knee"),
    "leg": ("de la pierna", "of the leg"),
    "foot": ("del pie", "of the foot"),
}
SYSTEM_PHRASE = {
    "skeletal": ("del sistema óseo", "the skeletal system"),
    "integumentary": ("del sistema tegumentario", "the integumentary system"),
    "cardiovascular": ("del sistema cardiovascular", "the cardiovascular system"),
    "muscular": ("del sistema muscular", "the muscular system"),
    "articular": ("del sistema articular", "the articular system"),
    "peripheral-nervous": ("del sistema nervioso periférico", "the peripheral nervous system"),
    "central-nervous": ("del sistema nervioso central", "the central nervous system"),
    "respiratory": ("del sistema respiratorio", "the respiratory system"),
    "digestive": ("del sistema digestivo", "the digestive system"),
    "urinary": ("del sistema urinario", "the urinary system"),
    "male-reproductive": ("del sistema reproductor masculino", "the male reproductive system"),
    "female-reproductive": ("del sistema reproductor femenino", "the female reproductive system"),
    "endocrine": ("del sistema endocrino", "the endocrine system"),
    "lymphatic": ("del sistema linfático", "the lymphatic system"),
    "sense-organs": ("de los órganos de los sentidos", "the sense organs"),
}


def structure_type(group: str, name: str) -> str:
    lowered = name.lower()
    for pattern, type_code in TYPE_BY_NAME.get(group, ()):
        if re.search(pattern, lowered):
            return type_code
    return GROUPS[group].structure_type


def systems_of(group: str, name: str) -> list[str]:
    systems = list(GROUPS[group].systems)
    for pattern, system in EXTRA_SYSTEMS:
        if re.search(pattern, name.lower()) and system not in systems:
            systems.append(system)
    return systems


def regions_of(group: str, name: str, lineage: str) -> list[str]:
    for pattern, regions in REGIONS_BY_NAME.get(group, ()):
        if re.search(pattern, name.lower()):
            return list(regions)
    if group in ("MUSCLE", "TENDON", "FASCIA", "LIGAMENT"):
        for region, pattern in REGION_BY_LINEAGE:
            if re.search(pattern, lineage):
                return [region]
    return []


def description(
    type_code: str, name: str, pairing: str, regions: list[str], systems: list[str]
) -> dict[str, str]:
    """Plantilla: «{Tipo} {par|impar} {de la región}. Forma parte {del sistema}.»"""
    is_set = name.lower().startswith("set of")
    noun_es, noun_en = TYPE_NOUN[type_code]
    pair_es = {"PAIRED": "par", "UNPAIRED": "impar"}.get(pairing, "")
    pair_en = {"PAIRED": "Paired", "UNPAIRED": "Unpaired"}.get(pairing, "")
    region_es, region_en = REGION_PHRASE[regions[0]] if regions else ("", "")
    system_es, system_en = SYSTEM_PHRASE[systems[0]]
    if is_set:
        members_es, members_en = SET_NOUN.get(type_code, ("estructuras", "structures"))
        head_es = " ".join(p for p in ("Conjunto", pair_es, "de", members_es, region_es) if p)
        head_en = " ".join(
            p for p in (pair_en or "", "set of", members_en, region_en) if p
        ).capitalize()
    else:
        head_es = " ".join(p for p in (noun_es, pair_es, region_es) if p)
        head_en = " ".join(p for p in (pair_en, noun_en, region_en) if p).capitalize()
    return {
        "es": f"{head_es}. Forma parte {system_es}.",
        "en": f"{head_en}. Part of {system_en}.",
    }


def build_structures(
    nodes: list[BodyNode], ontology: Ontology, names_es: dict[str, dict[str, Any]], lists_names
) -> list[dict[str, Any]]:
    """Entradas de curación de las estructuras genéricas que no son del esqueleto."""
    by_generic: dict[str, list[BodyNode]] = {}
    for node in nodes:
        if node.group in ("BONE", "COSTAL_CARTILAGE", "INTERVERTEBRAL_DISC"):
            continue
        by_generic.setdefault(node.generic, []).append(node)
    missing = sorted(set(by_generic) - set(names_es))
    if missing:
        raise ValueError(f"Faltan nombres en español: {', '.join(missing)}.")
    entries = []
    for generic, members in sorted(by_generic.items(), key=lambda item: int(item[0][3:])):
        group = members[0].group
        english = ontology.label(generic).strip() or members[0].generic_name
        english = english[0].upper() + english[1:]
        type_code = structure_type(group, english)
        systems = systems_of(group, english)
        lineage = " | ".join(
            ontology.label(ancestor).strip().lower()
            for ancestor in sorted(fma_ancestors(ontology, generic))
        )
        regions = regions_of(group, english, lineage)
        sides = {node.laterality for node in members}
        side_in_name = bool(re.search(r"\b(left|right)\b", english, re.IGNORECASE))
        is_set = english.lower().startswith("set of")
        # Un conjunto en una sola malla puede reunir los dos lados: no se dice si es par o impar.
        if sides & {"LEFT", "RIGHT"}:
            pairing = "PAIRED"
        else:
            pairing = "" if side_in_name or is_set else "UNPAIRED"
        names = names_es[generic]
        entries.append(
            {
                "key": generic,
                "fma": generic,
                "bodyparts3d_concept": {"id": generic, "name": lists_names.get(generic, "")},
                "group": group,
                "type": type_code,
                "layer": GROUPS[group].layer,
                "names": {
                    "es": {
                        "preferred": names["es"],
                        "synonyms": names.get("synonyms_es", []),
                        "abbreviations": [],
                        "obsolete": [],
                    },
                    "en": {
                        "preferred": english,
                        "synonyms": [],
                        "abbreviations": [],
                        "source": "FMA" if ontology.label(generic) else "BodyParts3D",
                    },
                },
                "systems": systems,
                "regions": regions,
                "description": description(type_code, english, pairing, regions, systems),
            }
        )
    return entries
