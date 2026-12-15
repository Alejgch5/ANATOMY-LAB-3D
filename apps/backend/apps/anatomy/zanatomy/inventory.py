"""Inventario de los objetos de Z-Anatomy y su correspondencia (ADR 0038).

Cada objeto exportado del modelo de Z-Anatomy (una malla o una curva con grosor) es un nodo del
GLB, con el nombre del propio objeto. Para cada uno se decide:

1. **Si entra** (``exclusion``): solo los sistemas anatómicos del modelo; ni etiquetas, ni
   regiones de superficie, ni áreas de inserción, ni referencias; ni los componentes que su
   licencia de referencia no permite usar (oído interno y riñón, no comerciales), ni el sistema
   nervioso central, porque no se puede separar lo que procede de «Brainder» y «White matter»
   (sin licencia declarada).
2. **Su lado**, por el sufijo de Z-Anatomy (``.l``, ``.r``; sin sufijo, impar).
3. **Su estructura**: el concepto de FMA 5.1.0 cuyo nombre o sinónimo coincide con el nombre del
   objeto (con las equivalencias explícitas de ``ALIASES``); si no lo hay, el propio nombre del
   objeto, si es un término de la TA2 de Z-Anatomy (de ella solo se usa la traducción española:
   no sus términos latinos ni sus códigos, cuya reutilización está por confirmar). Sin ninguno de
   los dos, el objeto no entra.
4. **Su grupo**: por los antepasados IS-A en FMA con las reglas del cuerpo de BodyParts3D
   (ADR 0037) y, si no deciden, por la colección de Z-Anatomy y el nombre.
"""

import re
from dataclasses import dataclass

from ..bodyparts3d.body import OVERRIDES, PART_OF_PROPERTIES, RULES, fma_ancestors
from ..fma.owl import Ontology
from .ta2 import Ta2Term

# Colecciones de sistema del modelo que entran, con su grupo por defecto.
SYSTEM_GROUPS: dict[str, str] = {
    "1: Skeletal system": "BONE",
    "3: Joints": "LIGAMENT",
    "4: Muscular system": "MUSCLE",
    "5: Cardiovascular system": "ARTERY",
    "6: Lymphoid organs": "LYMPHATIC",
    "7: Nervous system & Sense organs": "NERVE",
    "8: Visceral systems": "DIGESTIVE",
}
# Subcolecciones que afinan el grupo por defecto.
SUBSYSTEM_GROUPS: dict[str, str] = {
    "Sense organs": "SENSE",
    "Eye*": "SENSE",
    "Lacrimal apparatus": "SENSE",
    "Meninges": "CNS",
    "Respiratory system": "RESPIRATORY",
    "Digestive system": "DIGESTIVE",
    "Genital systems'": "GENITAL",
    "Urinary system": "URINARY",
    "Endocrine glands": "ENDOCRINE",
}
# Sistema nervioso central: no se puede distinguir qué procede de «Brainder» y «White matter».
CENTRAL_NERVOUS = {
    "Central nervous system",
    "Brain",
    "Cerebrum",
    "Telencephalon",
    "Neo-cortex",
    "Cerebellum",
    "Brainstem",
    "Diencephalon",
    "Left cerebral hemisphere",
    "Right cerebal hemisphere",
}
CORTEX = re.compile(r"\b(gyrus|gyri|sulcus|sulci)\b|^Lat_Fis", re.IGNORECASE)
INNER_EAR = re.compile(r"^(Cochlea|Vestibule|Tympanic membrane|Malleus|Incus|Stapes)$")
KIDNEY = re.compile(
    r"^(Kidney|Renal pelvis|Intrarenal (arteries|veins) of (left|right) kidney|"
    r"(Anterior|Posterior) branch of renal artery)$"
)

EXCLUSION_REASONS = {
    "outside": "Fuera de los sistemas anatómicos (regiones, inserciones o referencias).",
    "central": (
        "Sistema nervioso central: no se puede separar lo que procede de «Brainder» y «White "
        "matter», sin licencia declarada."
    ),
    "inner_ear": "«Anatomy of the Inner Ear» (University of Dundee): CC BY-NC-SA 4.0.",
    "kidney": "«Kidney» (Lissie Cowley): CC BY-NC 4.0.",
    "name": "Nombre que no es anatómico.",
    "empty": "Sin geometría.",
    "unmatched": "Sin concepto de FMA ni término de TA2.",
}

ORDINALS = ("first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth")
FINGERS = ("thumb", "index finger", "middle finger", "ring finger", "little finger")
TOES = ("big toe", "second toe", "third toe", "fourth toe", "little toe")
TEN_ORDINALS = (*ORDINALS, "tenth")
PHALANX = r"(distal|middle|proximal) phalanx"

# Equivalencias explícitas entre los nombres de Z-Anatomy y las etiquetas de FMA 5.1.0.
ALIASES: tuple[tuple[str, str], ...] = (
    *(
        (rf"^{PHALANX} of {ORDINALS[i]} finger of hand$", rf"\1 phalanx of {finger}")
        for i, finger in enumerate(FINGERS)
    ),
    *(
        (rf"^{PHALANX} of {ORDINALS[i]} finger of foot$", rf"\1 phalanx of {toe}")
        for i, toe in enumerate(TOES)
    ),
    *(
        (rf"^costal cartilage of {ordinal} rib$", f"{ordinal} costal cartilage")
        for ordinal in TEN_ORDINALS
    ),
    (r"^upper canine$", "secondary upper canine tooth"),
    (r"^lower canine$", "secondary lower canine tooth"),
    (r"^upper medial incisor$", "secondary upper central incisor tooth"),
    (r"^lower medial incisor$", "secondary lower central incisor tooth"),
    (r"^upper lateral incisor$", "secondary upper lateral incisor tooth"),
    (r"^lower lateral incisor$", "secondary lower lateral incisor tooth"),
    (r"^upper (first|second) premolar$", r"\1 maxillary premolar tooth"),
    (r"^lower (first|second) premolar$", r"\1 mandibular premolar tooth"),
    (r"^upper (first|second|third) molar tooth$", r"secondary \1 upper molar tooth"),
    (r"^lower (first|second|third) molar tooth$", r"secondary \1 mandibular molar tooth"),
    *(
        (rf"^vertebra c{number}$", f"{ORDINALS[number - 1]} cervical vertebra")
        for number in range(3, 8)
    ),
    (r"^triquetrum bone$", "triquetral"),
    (r"^navicular bone$", "navicular bone of foot"),
    (r"^inferior nasal concha bone$", "inferior nasal concha"),
    (r"^sesamoid bones of foot$", "sesamoid bone of foot"),
    (r"^nasal septal cartilage$", "septal nasal cartilage"),
    (r"^lateral process of nasal septal cartilage$", "lateral nasal cartilage"),
    # Las partes del esternón van al esternón, como en el esqueleto de BodyParts3D (ADR 0033).
    (r"^(manubrium of sternum|manubrium|body of sternum|xiphoid process)$", "sternum"),
)

SIDE = re.compile(r"\.(l|r)$")


@dataclass(frozen=True)
class ZNode:
    node: str
    name: str
    laterality: str
    key: str
    fma: str
    term: str
    group: str
    system: str
    regions: tuple[str, ...]


def split_name(name: str) -> tuple[str, str]:
    """``Median nerve.r`` → (``Median nerve``, ``RIGHT``)."""
    match = SIDE.search(name)
    if not match:
        return name, "MIDLINE"
    return name[: match.start()], "LEFT" if match.group(1) == "l" else "RIGHT"


def clean_name(base: str) -> str:
    """Quita las marcas de Z-Anatomy: asteriscos, comillas finales, paréntesis que envuelven el
    nombre (estructura inconstante) y espacios repetidos."""
    text = re.sub(r"\s+", " ", base.replace("*", "")).strip().rstrip("'").strip()
    if text.startswith("(") and text.endswith(")") and text.count("(") == 1:
        text = text[1:-1].strip()
    return text


def name_variants(name: str) -> list[str]:
    """Variantes para buscar en FMA (en minúsculas, por orden de preferencia: primero las
    equivalencias explícitas, que fijan el concepto que ya cura BodyParts3D)."""
    base = name.lower()
    variants = [base, re.sub(r"\s*\([^)]*\)", "", base).strip()]
    for variant in list(variants):
        for suffix in (" muscle", " muscles"):
            if variant.endswith(suffix):
                variants.append(variant[: -len(suffix)])
    aliases = [
        re.sub(pattern, replacement, variant)
        for variant in variants
        for pattern, replacement in ALIASES
        if re.search(pattern, variant)
    ]
    return list(dict.fromkeys(v for v in (*aliases, *variants) if v))


def exclusion(entry: dict) -> str | None:
    """Motivo por el que el objeto no entra, o None."""
    collections = set(entry["collections"])
    if not collections & set(SYSTEM_GROUPS):
        return "outside"
    base, _ = split_name(entry["name"])
    if collections & CENTRAL_NERVOUS or (
        "7: Nervous system & Sense organs" in collections and CORTEX.search(base)
    ):
        return "central"
    if INNER_EAR.match(base):
        return "inner_ear"
    if KIDNEY.match(base):
        return "kidney"
    if "?" in entry["name"] or not re.search(r"[A-Za-z]{3}", entry["name"]):
        return "name"
    if entry["triangles"] == 0:
        return "empty"
    return None


class FmaNames:
    """Conceptos de FMA por su etiqueta o sinónimo en minúsculas."""

    def __init__(self, ontology: Ontology):
        self.ontology = ontology
        self.index: dict[str, list[str]] = {}
        for concept, fma_class in ontology.classes.items():
            for text in (fma_class.label, *fma_class.synonyms):
                if text:
                    self.index.setdefault(text.lower(), []).append(concept)

    def find(self, name: str) -> str | None:
        for variant in name_variants(name):
            concepts = self.index.get(variant)
            if concepts:
                # Si varios comparten el nombre, el de la etiqueta (no el del sinónimo).
                labelled = [c for c in concepts if self.ontology.label(c).lower() == variant]
                return sorted(labelled or concepts, key=lambda c: (len(c), c))[0]
        return None


def find_term(terms: dict[str, Ta2Term], name: str) -> Ta2Term | None:
    for variant in (name.lower(), re.sub(r"\s*\([^)]*\)", "", name.lower()).strip()):
        if variant in terms:
            return terms[variant]
    return None


def _rule_group(own: str, lineage: str) -> str | None:
    for group, own_pattern, lineage_pattern in RULES:
        if re.search(own_pattern, own) or (lineage and re.search(lineage_pattern, lineage)):
            return group
    return None


def classify(ontology: Ontology, concept: str | None, name: str, entry: dict) -> str:
    """Grupo del objeto: las reglas del cuerpo por FMA y, si no deciden, su colección."""
    if concept and concept in OVERRIDES:
        return OVERRIDES[concept]
    own = ((ontology.label(concept) if concept else "") or name).strip().lower()
    collections = set(entry["collections"])
    system = next(c for c in SYSTEM_GROUPS if c in collections)
    if system == "1: Skeletal system":
        if re.search(r"costal cartilage", own):
            return "COSTAL_CARTILAGE"
        if re.search(r"intervertebral dis[ck]", own):
            return "INTERVERTEBRAL_DISC"
        if re.search(r"tooth|incisor|canine|molar", own):
            return "DIGESTIVE"
        if re.search(r"nasal cartilage|septal cartilage|alar cartilage", own):
            return "RESPIRATORY"
        return "BONE"
    if re.search(r"\bfascia\b|aponeurosis", own):
        return "FASCIA"
    lineage = ""
    if concept:
        lineage = " | ".join(
            sorted(ontology.label(a).strip().lower() for a in fma_ancestors(ontology, concept))
        )
    group = _rule_group(own, lineage)
    if group:
        return group
    if concept:
        # Una zona sin linaje propio pertenece al grupo del todo del que es parte.
        for prop in PART_OF_PROPERTIES:
            for whole in ontology.related(concept, prop):
                group = _rule_group(ontology.label(whole).strip().lower(), "")
                if group:
                    return group
    for collection, subgroup in SUBSYSTEM_GROUPS.items():
        if collection in collections:
            return subgroup
    if system == "5: Cardiovascular system" and re.search(r"vein|venous|sinus", own):
        return "VEIN"
    return SYSTEM_GROUPS[system]


# Regiones por las colecciones topográficas de Z-Anatomy (cuando FMA no da ninguna).
COLLECTION_REGIONS: tuple[tuple[str, str], ...] = (
    ("Head", "head"),
    ("Neck", "neck"),
    ("Back", "back"),
    ("Thorax", "thorax"),
    ("Abdomen", "abdomen"),
    ("Pelvis", "pelvis"),
    ("Right upper limb", "upper-limb"),
    ("Left upper limb", "upper-limb"),
    ("Right lower limb", "lower-limb"),
    ("Left lower limb", "lower-limb"),
)


def collection_regions(entry: dict) -> tuple[str, ...]:
    collections = set(entry["collections"])
    return tuple(
        dict.fromkeys(region for name, region in COLLECTION_REGIONS if name in collections)
    )


def build_nodes(
    objects: list[dict], ontology: Ontology, terms: dict[str, Ta2Term]
) -> tuple[list[ZNode], dict[str, str]]:
    """Nodos que entran y motivo de cada objeto que no entra."""
    names = FmaNames(ontology)
    nodes: list[ZNode] = []
    excluded: dict[str, str] = {}
    for entry in sorted(objects, key=lambda e: e["name"]):
        reason = exclusion(entry)
        if reason is None:
            base, laterality = split_name(entry["name"])
            name = clean_name(base)
            concept = names.find(name)
            term = find_term(terms, name)
            if concept is None and term is None:
                reason = "unmatched"
        if reason is not None:
            excluded[entry["name"]] = reason
            continue
        key = concept or f"ZA:{name}"
        system = next(c for c in SYSTEM_GROUPS if c in entry["collections"])
        nodes.append(
            ZNode(
                node=entry["name"],
                name=name,
                laterality=laterality,
                key=key,
                fma=concept or "",
                term=term.english if term else "",
                group=classify(ontology, concept, name, entry),
                system=system,
                regions=collection_regions(entry),
            )
        )
    return nodes, excluded
