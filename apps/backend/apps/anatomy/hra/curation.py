"""Curación de las estructuras del cuerpo femenino del HRA que el proyecto aún no tiene (ADR 0039).

Es una PROPUESTA pendiente de revisión académica (ADR 0025 y 0032), con las mismas reglas que
el cuerpo de BodyParts3D y Z-Anatomy (``bodyparts3d.curation`` y ``zanatomy.curation``):

- **Nombre inglés:** la etiqueta de FMA 5.1.0 del concepto o, para lo identificado solo por
  Uberon, la etiqueta de Uberon. Sin latín ni códigos de TA2 (PRV-0003).
- **Nombre español:** la traducción de TA2 de Z-Anatomy (Carlos Torres Villar) si su término
  inglés coincide con la etiqueta o un sinónimo del concepto; si no, la tabla
  ``hra_names_es.json`` (propuesta preparada con ayuda de IA, revisable).
- **Tipo, capa y sistemas:** los del grupo, afinados por el nombre (``TYPE_BY_NAME``).
- **Regiones:** las reglas del cuerpo por el nombre y FMA; si no dan ninguna, la del componente
  del HRA en el que está el nodo (``PATH_REGIONS``: «blood vasculature of uterus» → pelvis).
- **Descripción:** la plantilla del cuerpo (tipo, par o impar, región y sistema).
"""

import re
from collections import Counter
from typing import Any

from ..bodyparts3d import curation as body_curation
from ..bodyparts3d.body import GROUPS, fma_ancestors
from ..fma.owl import Ontology
from ..zanatomy import curation as z_curation
from ..zanatomy.ta2 import Ta2Term
from .glb import GlbNode
from .inventory import SIDE_WORD, FmaIndex, HraNode
from .uberon import Uberon

ES_SOURCE_TA2 = "Z-Anatomy (TA2)"
# Distancia al plano medio (X = 0) bajo la que una estructura modelada una vez es impar (m).
MIDLINE_BAND = 0.02
ES_SOURCE_PROPOSAL = "Propuesta del proyecto"

# Tipos por el nombre inglés dentro de cada grupo (antes de las reglas de Z-Anatomy y del cuerpo).
TYPE_BY_NAME: dict[str, tuple[tuple[str, str], ...]] = {
    "GENITAL_FEMALE": (
        (r"mesosalpinx|mesovarium", "MEMBRANE"),
        (r"ligament", "LIGAMENT"),
        (r"pouch|ostium|\bos\b", "SPACE"),
    ),
    "BREAST": (
        (r"ligament", "LIGAMENT"),
        (r"adipose", "TISSUE"),
        (r"lactiferous gland", "GLAND"),
    ),
    "SKIN": ((r"adipose", "TISSUE"),),
    "DIGESTIVE": (
        (r"sphincter", "MUSCLE"),
        (r"ligament", "LIGAMENT"),
        (r"omentum", "MEMBRANE"),
        (r"mucosa", "TISSUE"),
    ),
    "BONE": (
        (r"compact bone|trabecular bone", "TISSUE"),
        (r"condyle|fossa|surface of", "ORGAN"),
    ),
    "INTERVERTEBRAL_DISC": ((r"nucleus pulposus", "TISSUE"),),
    "SENSE": (
        (r"humor", "TISSUE"),
        (r"conjunctiva", "MEMBRANE"),
        (r"trabecular tissue", "TISSUE"),
    ),
    "URINARY": ((r"muscle", "MUSCLE"),),
    "CNS": (
        (
            r"\bnucle(us|i)\b|nuclear (group|complex)|claustrum|substantia nigra|zona incerta|"
            r"olivary complex",
            "NUCLEUS",
        ),
        (r"peduncle|\btract\b|radiation", "TRACT"),
    ),
}

# Región por el componente del HRA (antepasado del nodo), del más específico al más general.
PATH_REGIONS: tuple[tuple[str, str], ...] = (
    ("VH_F_blood_vasculature_of_uterus", "pelvis"),
    ("VH_F_blood_vasculature_of_eye", "face"),
    ("VH_F_blood_vasculature_of_kidney", "abdomen"),
    ("VH_F_blood_vasculature_of_large_intestine", "abdomen"),
    ("VH_F_blood_vasculature_of_spleen", "abdomen"),
    ("VH_F_blood_vasculature_of_gallbladder", "abdomen"),
    ("VH_F_blood_vasculature_of_liver", "abdomen"),
    ("VH_F_blood_vasculature_of_heart", "thorax"),
    ("VH_F_upper_urinary_tract", "abdomen"),
    ("VH_F_urinary_bladder", "pelvis"),
    ("VH_F_lower_limb", "knee"),
    ("VH_F_muscles_of_knee", "knee"),
    ("VH_F_muscles_of_eye", "face"),
    ("VH_F_vertebral_column", "vertebral-column"),
    ("VH_F_pelvis", "pelvis"),
    ("VH_F_mammary_gland", "thorax"),
    ("VH_F_subcutaneous_abdominal_adipose_tissue", "abdomen"),
    ("VH_F_reproductive_system", "pelvis"),
    ("VH_F_lungs", "thorax"),
    ("VH_F_tracheobronchial_tree", "thorax"),
    ("VH_F_larynx", "neck"),
    ("VH_F_heart", "thorax"),
    ("VH_F_mouth", "face"),
    ("VH_F_palatine_tonsil", "face"),
    ("VH_F_liver", "abdomen"),
    ("VH_F_pancreas", "abdomen"),
    ("VH_F_biliary_tree", "abdomen"),
    ("VH_F_small_intestine", "abdomen"),
    ("VH_F_colon", "abdomen"),
    ("VH_F_visceral_adipose", "abdomen"),
    ("VH_F_spleen", "abdomen"),
    ("VH_F_thymus", "thorax"),
    ("VH_F_spinal_cord", "vertebral-column"),
    ("VH_F_eyes", "face"),
    ("VH_F_nerves_of_eye", "face"),
    ("Allen_brain", "head"),
)


def structure_type(group: str, name: str) -> str:
    lowered = name.lower()
    for pattern, type_code in TYPE_BY_NAME.get(group, ()):
        if re.search(pattern, lowered):
            return type_code
    return z_curation.structure_type(group, name)


def path_regions(paths: list[tuple[str, ...]]) -> list[str]:
    regions: list[str] = []
    for path in paths:
        for component, region in PATH_REGIONS:
            if component in path:
                regions.append(region)
                break
    return list(dict.fromkeys(regions))


def spanish_term(
    key: str, ontology: Ontology, uberon: Uberon, terms: dict[str, Ta2Term]
) -> Ta2Term | None:
    """Término de TA2 (con traducción española) cuyo nombre inglés es la etiqueta o un sinónimo
    del concepto."""
    if key.startswith("FMA"):
        texts = [ontology.label(key), *ontology.synonyms(key)]
    else:
        texts = [uberon.labels.get(key, ""), *uberon.synonyms.get(key, [])]
    for text in texts:
        term = terms.get(text.strip().lower()) if text else None
        if term and term.spanish.strip():
            return term
    return None


def pairing_of(
    key: str, members: list[HraNode], glb: dict[str, GlbNode], index: FmaIndex, english: str
) -> str:
    """«PAIRED», «UNPAIRED» o «» (no se afirma): par si el modelo tiene sus dos lados o FMA sus
    clases con lado; impar si el HRA la modela una sola vez sobre la línea media (su centro a
    menos de ``MIDLINE_BAND`` del plano medio: el del cuerpo del modelo no está exactamente en
    X = 0); si no (una malla a un lado, como el ciego o el ostio abdominal de una sola tuba), no
    se dice."""
    if {node.laterality for node in members} & {"LEFT", "RIGHT"}:
        return "PAIRED"
    if key.startswith("FMA") and index.lateral_classes(key):
        return "PAIRED"
    if SIDE_WORD.search(english):
        return ""
    if all(abs(glb[n.node].center[0]) <= MIDLINE_BAND for n in members):
        return "UNPAIRED"
    return ""


def build_structures(
    nodes: list[HraNode],
    glb: dict[str, GlbNode],
    existing: set[str],
    ontology: Ontology,
    uberon: Uberon,
    terms: dict[str, Ta2Term],
    names_es: dict[str, dict[str, Any]],
) -> list[dict[str, Any]]:
    """Entradas de las estructuras nuevas (las claves que no están en ``existing``)."""
    by_key: dict[str, list[HraNode]] = {}
    for node in nodes:
        if node.key not in existing:
            by_key.setdefault(node.key, []).append(node)
    index = FmaIndex(ontology)
    entries = []
    missing = []
    for key, members in sorted(by_key.items()):
        group = Counter(node.group for node in members).most_common(1)[0][0]
        english = members[0].name
        term = spanish_term(key, ontology, uberon, terms)
        proposal = names_es.get(key)
        if term is None and proposal is None:
            missing.append(f"{key} «{english}»")
            continue
        type_code = structure_type(group, english)
        systems = body_curation.systems_of(group, english)
        lineage = ""
        if key.startswith("FMA"):
            lineage = " | ".join(
                sorted(ontology.label(a).strip().lower() for a in fma_ancestors(ontology, key))
            )
        regions = body_curation.regions_of(group, english, lineage) or path_regions(
            [glb[node.node].path for node in members]
        )
        pairing = pairing_of(key, members, glb, index, english)
        if term is not None:
            spanish = {"preferred": term.spanish.strip(), "synonyms": [], "source": ES_SOURCE_TA2}
        else:
            spanish = {
                "preferred": proposal["es"],
                "synonyms": proposal.get("synonyms_es", []),
                "source": ES_SOURCE_PROPOSAL,
            }
        hra_names = sorted({node.node for node in members})
        entries.append(
            {
                "key": key,
                "fma": key if key.startswith("FMA") else "",
                "uberon": next((n.uberon for n in members if n.uberon), ""),
                "group": group,
                "type": type_code,
                "layer": GROUPS[group].layer,
                "names": {
                    "es": {
                        "preferred": spanish["preferred"],
                        "synonyms": spanish["synonyms"],
                        "abbreviations": [],
                        "obsolete": [],
                        "source": spanish["source"],
                    },
                    "en": {
                        "preferred": english,
                        "synonyms": [],
                        "abbreviations": [],
                        "source": "FMA" if key.startswith("FMA") else "Uberon",
                    },
                },
                "hra_nodes": hra_names,
                "systems": systems,
                "regions": regions,
                "description": body_curation.description(
                    type_code, english, pairing, regions, systems
                ),
            }
        )
    if missing:
        raise ValueError(f"Faltan nombres en español: {', '.join(missing)}.")
    return entries
