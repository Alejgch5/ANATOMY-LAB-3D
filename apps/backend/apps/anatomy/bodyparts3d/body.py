"""Inventario de todas las mallas de BodyParts3D 4.0 y su clasificación (ADR 0037).

Cada malla (nodo del GLB, con el identificador de archivo FJ de BodyParts3D) se asigna a:

1. **Su concepto** (el más específico de la lista de BodyParts3D).
2. **Su estructura genérica** (ADR 0015): si el nombre lleva «left» o «right» y hay un padre
   IS-A con el mismo nombre sin el lado («Left femur» → «femur»), la estructura es ese padre y el
   lado va al mapeo. Si no lo hay, el lado forma parte del nombre de la estructura («Left colic
   artery» es una arteria distinta de la cólica derecha) y la estructura es el propio concepto.
   Las tres partes del esternón se agrupan en el esternón, como en el esqueleto (ADR 0033).
3. **Su grupo**: los del esqueleto, por las mismas raíces del árbol de BodyParts3D que el
   esqueleto; los demás, por los antepasados IS-A del concepto genérico en FMA 5.1.0 con las
   reglas ordenadas de ``RULES`` y las excepciones explícitas de ``OVERRIDES``.

Del grupo salen el tipo de estructura, la capa del visor y el sistema (``GROUPS``).
"""

import re
from dataclasses import dataclass

from ..fma.owl import Ontology
from .lists import Bp3dLists

SKELETON_ROOTS = {
    "BONE": "FMA5018",  # bone organ
    "COSTAL_CARTILAGE": "FMA7591",  # costal cartilage
    "INTERVERTEBRAL_DISC": "FMA10446",  # intervertebral disk
}
STERNUM = ("FMA7485", "sternum")
STERNUM_PARTS = {"FJ3290": "FMA7486", "FJ3178": "FMA7487", "FJ3153": "FMA7488"}
# Duplicados geométricos exactos (mismos vértices y caras, mismo concepto): se conserva uno. La
# tubería de activos se detiene si encuentra otro duplicado sin declarar aquí.
EXCLUDED = {
    "FJ2772": "Duplicado geométrico exacto de FJ3201 (hueso hioides).",
    "FJ2013": "Duplicado geométrico exacto de FJ1846 (arteria celíaca).",
    "FJ2386": "Duplicado geométrico exacto de FJ1916 (rama del lóbulo caudado de la arteria "
    "hepática derecha).",
    "FJ2394": "Duplicado geométrico exacto de FJ1924 (rama del lóbulo derecho de la arteria "
    "hepática derecha).",
    "FJ2769": "Duplicado geométrico exacto de FJ2440 (cartílago cricoides).",
}


@dataclass(frozen=True)
class Group:
    structure_type: str
    layer: str
    systems: tuple[str, ...]


GROUPS: dict[str, Group] = {
    "BONE": Group("BONE", "BONES", ("skeletal",)),
    "COSTAL_CARTILAGE": Group("CARTILAGE", "BONES", ("skeletal",)),
    "INTERVERTEBRAL_DISC": Group("CARTILAGE", "BONES", ("skeletal", "articular")),
    "SKIN": Group("ORGAN", "SKIN", ("integumentary",)),
    "HEART": Group("ORGAN", "ORGANS", ("cardiovascular",)),
    "ARTERY": Group("ARTERY", "ARTERIES", ("cardiovascular",)),
    "VEIN": Group("VEIN", "VEINS", ("cardiovascular",)),
    "MUSCLE": Group("MUSCLE", "MUSCLES", ("muscular",)),
    "TENDON": Group("TENDON", "TENDONS", ("muscular",)),
    "FASCIA": Group("FASCIA", "FASCIA", ("muscular",)),
    "LIGAMENT": Group("LIGAMENT", "LIGAMENTS", ("articular",)),
    "NERVE": Group("NERVE", "NERVES", ("peripheral-nervous",)),
    "CNS": Group("ORGAN", "NERVES", ("central-nervous",)),
    "RESPIRATORY": Group("ORGAN", "ORGANS", ("respiratory",)),
    "DIGESTIVE": Group("ORGAN", "ORGANS", ("digestive",)),
    "URINARY": Group("ORGAN", "ORGANS", ("urinary",)),
    "GENITAL": Group("ORGAN", "ORGANS", ("male-reproductive",)),
    "ENDOCRINE": Group("GLAND", "ORGANS", ("endocrine",)),
    "LYMPHATIC": Group("ORGAN", "LYMPHATIC", ("lymphatic",)),
    "SENSE": Group("ORGAN", "ORGANS", ("sense-organs",)),
    # Grupos del cuerpo femenino del Human Reference Atlas (ADR 0039).
    "GENITAL_FEMALE": Group("ORGAN", "ORGANS", ("female-reproductive",)),
    "BREAST": Group("ORGAN", "ORGANS", ("integumentary", "female-reproductive")),
}

# (grupo, expresión sobre el nombre del concepto, expresión sobre sus antepasados IS-A en FMA).
# El orden importa: la primera que coincide decide.
RULES: tuple[tuple[str, str, str], ...] = (
    ("SKIN", r"^(skin|hair|eyebrow|pubic hair|hair of head)\b", r"\b(integument|skin|hair)\b"),
    (
        "HEART",
        r"(papillary muscle|cusp of|leaflet of|\bvalve\b|cavity of (atrium|ventricle)|"
        r"wall of (atrium|ventricle))",
        r"\b(heart|cardiac chamber|cardiac valve|wall of heart)\b",
    ),
    ("SENSE", r"(check ligament|suspensory ligament of lens|trochlea of superior oblique)", r"$^"),
    # Músculos de la laringe y el tirohioideo (no son cartílagos ni membranas de la laringe).
    (
        "MUSCLE",
        r"(crico-arytenoid|thyro-arytenoid|\bvocalis\b|transverse arytenoid|oblique arytenoid|"
        r"aryepiglotticus|^thyrohyoid$)",
        r"$^",
    ),
    ("ENDOCRINE", r"(adrenal gland|pituitary gland|thyroid gland|parathyroid)", r"\bendocrine\b"),
    ("DIGESTIVE", r"(hepatovenous segment|taenia)", r"$^"),
    (
        "ARTERY",
        r"(arter|aorta|celiac trunk|pulmonary trunk|costocervical trunk|thyrocervical trunk|"
        r"palmar arch|plantar arch)",
        r"(arterial tree|\bartery\b|systemic artery|pulmonary artery)",
    ),
    (
        "VEIN",
        r"(vein|vena|venous|coronary sinus)",
        r"(venous tree|\bvein\b|systemic vein|pulmonary vein)",
    ),
    ("TENDON", r"(\btendon\b|tendinous arch)", r"^tendon$"),
    ("FASCIA", r"(iliotibial tract|linea alba|flexor retinaculum)", r"$^"),
    (
        "RESPIRATORY",
        r"(bronch|trachea|\blung\b|laryn|epiglott|arytenoid cartilage|cricoid|thyroid cartilage|"
        r"corniculate|cuneiform cartilage|nasal cartilage|alar cartilage|vocal ligament|"
        r"conus elasticus|thyrohyoid membrane|thyrohyoid ligament|cricothyroid ligament|"
        r"epiglottic ligament)",
        r"(tracheobronchial|bronchial tree|larynx|laryngeal)",
    ),
    (
        "LIGAMENT",
        r"(ligament|interosseous membrane|retinaculum)",
        r"\b(ligament|ligament organ)\b",
    ),
    ("CNS", r"(optic chiasm|optic tract)", r"$^"),
    ("NERVE", r"(\bnerve\b|ganglion)", r"(\bnerve\b|neural tree organ)"),
    (
        "CNS",
        r"(ventricle|aqueduct|central canal|interventricular foramen|choroid plexus|thalam|"
        r"hippocamp|tentorium|interpeduncular fossa|pineal|cerebr|cerebell|\bbrain|\bpons\b|"
        r"medulla oblongata|midbrain|spinal cord|gyrus|lobule|"
        r"(occipital|frontal|parietal|temporal) lobe|insula|corpus callosum|"
        r"commissure|fornix|capsule|colliculus|geniculate|caudate nucleus|putamen|globus|"
        r"amygdala|habenula|mammillary|stria|septum of telencephalon|lamina terminalis|"
        r"tuber cinereum|white matter)",
        r"(neuraxis|\bbrain\b|cerebral hemisphere|spinal cord|meninx|dura mater)",
    ),
    ("MUSCLE", r"(muscle|muscul|raphe|tendinous ring)", r"(muscle|musculature)"),
    (
        "DIGESTIVE",
        r"(tooth|gingiva|tongue|^lip$|salivary|sublingual|submandibular|pharyn|esophag|stomach|"
        r"duoden|jejun|ileum|ileocecal|colon|cecum|rectum|appendix|liver|hepatic|biliary|"
        r"cystic duct|gallbladder|pancrea|mesentery|mesocolon)",
        r"(alimentary|digestive|tooth|intestine|liver|biliary|pancrea)",
    ),
    ("URINARY", r"(kidney|\brenal|ureter|urinary bladder|urethra)", r"(kidney|urinary)"),
    (
        "GENITAL",
        r"(testis|epididym|deferent duct|seminal vesicle|prostate|penis|glans)",
        r"(genital|testis|penis)",
    ),
    ("LYMPHATIC", r"(spleen|thymus|lymph|tonsil)", r"(lymphoid|lymphatic)"),
    (
        "SENSE",
        r"(eyeball|cornea|\biris\b|\blens\b|sclera|choroid|retina|vitreous|ciliar|lacrimal|"
        r"eyelid|tarsal plate|external ear)",
        r"(eyeball|\beye\b|retina|lacrimal|\bear\b|orbit)",
    ),
)

# Propiedades de FMA por las que una zona hereda el grupo de su todo.
PART_OF_PROPERTIES = ("regional_part_of", "constitutional_part_of")

# Excepciones explícitas (concepto genérico → grupo), cada una con su motivo en el ADR 0037.
OVERRIDES: dict[str, str] = {
    # Zonas del trapecio sin linaje en FMA 5.1.0 ni en el árbol de BodyParts3D (solo «organ
    # zone»): su nombre las sitúa en el músculo trapecio.
    "FMA32555": "MUSCLE",  # ascending part of trapezius
    "FMA32557": "MUSCLE",  # descending part of trapezius
}


def laterality_of(name: str) -> str:
    if re.search(r"\bleft\b", name, re.IGNORECASE):
        return "LEFT"
    if re.search(r"\bright\b", name, re.IGNORECASE):
        return "RIGHT"
    return "MIDLINE"


def _normalized(name: str) -> str:
    return re.sub(r"\s+muscle$", "", name.strip().lower())


@dataclass(frozen=True)
class BodyNode:
    node: str
    concept: str
    name: str
    generic: str
    generic_name: str
    laterality: str
    group: str


class BodyInventory:
    def __init__(self, lists: Bp3dLists, ontology: Ontology, header_names: dict[str, str]):
        self.lists = lists
        self.ontology = ontology
        self.header_names = header_names

    def generic(self, concept: str, name: str) -> tuple[str, str, str]:
        laterality = laterality_of(name)
        if laterality == "MIDLINE":
            return concept, self.lists.names.get(concept, name), "MIDLINE"
        target = _normalized(re.sub(r"\b(left|right)\s+", "", name, flags=re.IGNORECASE))
        for parent in self.lists.parents.get(concept, ()):
            if _normalized(self.lists.names.get(parent, "")) == target:
                return parent, self.lists.names[parent], laterality
        # El lado es parte del nombre: estructura propia, sin lado en el mapeo.
        return concept, self.lists.names.get(concept, name), "MIDLINE"

    def skeleton_group(self, concept: str) -> str | None:
        lineage = self.lists.ancestors(concept) | {concept}
        for group, root in SKELETON_ROOTS.items():
            if root in lineage:
                return group
        return None

    def classify(self, concept: str, name: str) -> str:
        if concept in OVERRIDES:
            return OVERRIDES[concept]
        own = (self.ontology.label(concept) or name).strip().lower()
        # Antepasados en FMA 5.1.0 y, para las zonas sin linaje en FMA, en el árbol de la propia
        # BodyParts3D (FMA 3.0): «ascending part of trapezius» es allí una «zone of muscle organ».
        lineage = " | ".join(
            sorted(
                {
                    self.ontology.label(ancestor).strip().lower()
                    for ancestor in fma_ancestors(self.ontology, concept)
                }
                | {self.lists.names.get(a, "").lower() for a in self.lists.ancestors(concept)}
            )
        )
        for group, own_pattern, lineage_pattern in RULES:
            if re.search(own_pattern, own) or (lineage and re.search(lineage_pattern, lineage)):
                return group
        # Una zona sin linaje propio («Ascending part of trapezius» es solo una «Organ zone»)
        # pertenece al grupo del todo del que es parte.
        for prop in PART_OF_PROPERTIES:
            for whole in self.ontology.related(concept, prop):
                try:
                    return self.classify(whole, self.ontology.label(whole))
                except ValueError:
                    continue
        raise ValueError(f"{concept} («{name}»): ninguna regla lo clasifica.")

    def nodes(self) -> list[BodyNode]:
        result = []
        unclassified: set[str] = set()
        for file in self.lists.files():
            if file in EXCLUDED:
                continue
            concept = self.lists.concept_of(file)
            name = self.header_names.get(file) or self.lists.names[concept]
            if file in STERNUM_PARTS:
                if concept != STERNUM_PARTS[file]:
                    raise ValueError(f"{file} no es la parte del esternón esperada ({concept}).")
                generic, generic_name, laterality = STERNUM[0], STERNUM[1], "MIDLINE"
                group = "BONE"
            else:
                generic, generic_name, laterality = self.generic(concept, name)
                try:
                    group = self.skeleton_group(concept) or self.classify(generic, generic_name)
                except ValueError:
                    unclassified.add(f"{generic} «{generic_name}»")
                    continue
            result.append(BodyNode(file, concept, name, generic, generic_name, laterality, group))
        if unclassified:
            raise ValueError(f"Conceptos sin clasificar: {', '.join(sorted(unclassified))}.")
        return result


def fma_ancestors(ontology: Ontology, concept: str) -> set[str]:
    found: set[str] = set()
    stack = list(ontology.parents(concept))
    while stack:
        parent = stack.pop()
        if parent not in found:
            found.add(parent)
            stack.extend(ontology.parents(parent))
    return found
