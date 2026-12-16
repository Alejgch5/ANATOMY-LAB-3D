"""Inventario del cuerpo femenino del Human Reference Atlas y su correspondencia (ADR 0039).

Cada nodo con malla del GLB del HRA es un nodo del modelo del proyecto, con el mismo nombre. Para
cada uno se decide:

1. **Si entra** (``exclusion``). No entran la placenta (un modelo esculpido que el conjunto
   coloca fuera del cuerpo, por delante del abdomen), el nódulo linfático (hecho con datos de
   ratón) ni los puntos y superficies de referencia del registro espacial (entesis...).
2. **Su concepto**, por este orden (``METHODS``):

   a. Las correcciones explícitas de ``CORRECTIONS``: errores del crosswalk del HRA comprobados
      con el nombre del nodo, su etiqueta y su posición.
   b. El identificador del crosswalk: el de FMA, o el de Uberon por su referencia cruzada a FMA
      (si hay varias, la de la misma etiqueta).
   c. La etiqueta del crosswalk o la de Uberon, si coincide con una etiqueta o un sinónimo de
      FMA 5.1.0 (un único concepto).
   d. Las equivalencias explícitas de ``EQUIVALENCES``.
   e. Un término de Uberon sin FMA: la estructura se identifica por el término de Uberon.
   f. Sin fila en el crosswalk: el nombre del nodo, si coincide con una etiqueta o un sinónimo
      de FMA; si no, el concepto de su homólogo del otro lado; si no, el del grupo cuyo nombre
      lleva delante (las zonas de un tejido).

   Sin concepto, la malla queda en el modelo como **contexto**: se ve, pero no se puede
   seleccionar ni tiene ficha (no se inventa su identidad).
3. **Su estructura genérica** (ADR 0015): la clase sin lado de FMA (padre IS-A con el mismo
   nombre sin «left» ni «right»), y el esternón para sus partes (ADR 0033).
4. **Su lado**, por la posición: +X es la izquierda del sujeto (comprobado con el corazón, el
   bazo, el hígado y los riñones del propio modelo). Cada nodo se compara con su homólogo del
   otro lado; sin homólogo, cuenta el signo de X. El nombre no basta: el cerebro de Allen está
   reflejado y todos sus nodos «_L» quedan a la derecha del sujeto. Las dos mitades de una
   estructura impar (sin clases con lado en FMA y cuyas mallas se tocan en la línea media) son
   una sola estructura sin lado.
5. **Su grupo** (tipo, capa y sistema): el componente del HRA (mama, aparato reproductor,
   esqueleto, piel) y, en lo demás, las reglas del cuerpo de BodyParts3D por FMA (ADR 0037).
"""

import csv
import re
from collections import defaultdict
from dataclasses import dataclass
from pathlib import Path

from ..bodyparts3d.body import OVERRIDES, PART_OF_PROPERTIES, fma_ancestors
from ..fma.owl import Ontology
from ..zanatomy.inventory import _rule_group
from .glb import GlbNode
from .uberon import Uberon

# Componentes del conjunto que no entran (ver source.HRA["components"]).
EXCLUDED_COMPONENTS = {"VH_F_placenta": "placenta", "Yao_lymph_node": "mouse"}
LANDMARK = re.compile(r"enthesis|perichondular|distal_most_point", re.IGNORECASE)

EXCLUSION_REASONS = {
    "placenta": (
        "Placenta a término esculpida (3D Reference Organ for Placenta, Full Term, Female v1.1): "
        "el conjunto la coloca fuera del cuerpo, por delante del abdomen."
    ),
    "mouse": (
        "Nódulo linfático elaborado con datos de ratón (3D Reference Organ for Lymph Node, "
        "Female v1.4): no es anatomía humana."
    ),
    "landmark": (
        "Punto o superficie de referencia del registro espacial (entesis, superficies "
        "pericondrales, puntos extremos), no una estructura anatómica."
    ),
}
CONTEXT_REASON = (
    "Sin concepto identificable: el crosswalk del HRA no lo identifica y su nombre no coincide "
    "con una etiqueta ni un sinónimo de FMA 5.1.0. Se ve en el modelo, pero no se puede "
    "seleccionar."
)

METHODS = {
    "correction": "Corrección explícita de un error del crosswalk (CORRECTIONS).",
    "crosswalk_fma": "Identificador de FMA del crosswalk del HRA.",
    "uberon_fma": "Término de Uberon del crosswalk y su referencia cruzada a FMA.",
    "label": "Etiqueta del crosswalk o de Uberon igual a una etiqueta o un sinónimo de FMA.",
    "equivalence": "Equivalencia explícita entre Uberon y FMA (EQUIVALENCES).",
    "uberon": "Término de Uberon del crosswalk, sin concepto en FMA.",
    "name": "Nombre del nodo igual a una etiqueta o un sinónimo de FMA.",
    "counterpart": "Concepto del nodo homólogo del otro lado.",
    "group": "Concepto del grupo cuyo nombre lleva el nodo (zona de un tejido).",
}

# Errores del crosswalk v1.10 comprobados: nodo → (identificador del crosswalk, concepto de
# FMA correcto, motivo). Si el crosswalk cambia, la curación se detiene para revisarlos.
CORRECTIONS: dict[str, tuple[str, str, str]] = {
    "VH_F_superior_rectal_vein": (
        "UBERON:0035040",
        "FMA15393",
        "El crosswalk da la arteria rectal superior; el nodo es la vena rectal superior.",
    ),
    "VH_F_inferior_mesenteric_vein": (
        "UBERON:0001182",
        "FMA15391",
        "El crosswalk da la arteria mesentérica superior; el nodo es la vena mesentérica inferior.",
    ),
    "VH_F_pulmonary_vein_R_inf": (
        "FMA:49913",
        "FMA49911",
        "El crosswalk da la vena pulmonar inferior izquierda; el nombre (R) y la posición "
        "(a la derecha del sujeto) son de la derecha.",
    ),
    "VH_F_pulmonary_vein_L_inf": (
        "FMA:49911",
        "FMA49913",
        "El crosswalk da la vena pulmonar inferior derecha; el nombre (L) y la posición "
        "(a la izquierda del sujeto) son de la izquierda.",
    ),
    "VH_F_left_anterior_descending_artery": (
        "FMA:8636",
        "FMA3862",
        "El crosswalk da la rama descendente anterior de la arteria pulmonar izquierda; el nodo "
        "es una arteria del corazón (grupo «arteries of heart»): la rama interventricular "
        "anterior de la arteria coronaria izquierda (descendente anterior).",
    ),
    "VH_F_duodenum_superior": (
        "FMA:7206",
        "FMA14926",
        "El crosswalk da el duodeno entero, pero su etiqueta y el nombre del nodo son la parte "
        "superior del duodeno (las otras tres partes tienen su propio concepto).",
    ),
}

# Mallas cuya posición contradice su nombre y su fila del crosswalk: quedan como contexto.
CONTEXT_OVERRIDES: dict[str, str] = {
    "VH_F_abdominal_ostium_of_uterine_tube": (
        "El nombre y el crosswalk dicen «ostio abdominal de la tuba uterina», pero la malla "
        "está dentro del útero (X de -4,0 a +1,3 cm), lejos de los extremos fimbriados de las "
        "tubas (X ≈ +4 y -7 cm): no se le asigna identidad."
    ),
}

# Equivalencias explícitas Uberon → FMA cuando Uberon no da la referencia cruzada.
EQUIVALENCES: dict[str, tuple[str, str]] = {
    "UBERON:0018140": (
        "FMA62088",
        "«Mammary lobe» (Uberon) es el lóbulo de la glándula mamaria: FMA 5.1.0 recoge «Lobe of "
        "mammary gland» como sinónimo de «Lactiferous gland» (FMA62088).",
    ),
}

# Variantes del nombre de un nodo que FMA escribe de otra forma (sin fila en el crosswalk).
NAME_ALIASES: dict[str, str] = {
    "ventral posterior lateral nucleus": "ventral posterolateral nucleus",
}
# Coincidencias por nombre rechazadas: FMA da como sinónimo de un concepto el nombre de un nodo
# que el propio modelo distingue de otro (el cerebro de Allen separa ambas estructuras).
NAME_REJECTED: dict[str, str] = {
    "Allen_gyrus_ambiens": (
        "FMA da «Gyrus ambiens» como sinónimo de «Limen of insula», pero el atlas de Allen "
        "distingue el giro ambiens del limen de la ínsula (otro nodo del modelo)."
    ),
    "Allen_lateral_olfactory_gyrus": (
        "FMA da «Lateral olfactory gyrus» como sinónimo de «Prepyriform area», que ya es el "
        "concepto de otro nodo del modelo («piriform region», por el crosswalk)."
    ),
}

# Partes del esternón → esternón, como en el esqueleto de BodyParts3D (ADR 0033).
STERNUM = "FMA7485"
STERNUM_PARTS = {"FMA7486", "FMA7487", "FMA7488"}

SIDE_TOKENS = {"L": "LEFT", "left": "LEFT", "R": "RIGHT", "right": "RIGHT"}
SIDE_WORD = re.compile(r"\b(left|right)\b", re.IGNORECASE)
PREFIX = re.compile(r"^(VH_F_|Allen_)")
# Sin homólogo, un centro a menos de esto de la línea media no decide el lado (m).
MIDLINE_TOLERANCE = 0.005

# Grupo por defecto de cada sistema del HRA (nodo de primer nivel bajo «VH_F»).
SYSTEM_GROUPS = {
    "VH_F_integumentary_system": "SKIN",
    "VH_F_nervous_system": "CNS",
    "VH_F_muscular_system": "MUSCLE",
    "VH_F_reproductive_system": "GENITAL_FEMALE",
    "VH_F_digestive_system": "DIGESTIVE",
    "VH_F_urinary_system": "URINARY",
    "VH_F_circulatory_system": "ARTERY",
    "VH_F_respiratory_system": "RESPIRATORY",
    "VH_F_lymphatic_system": "LYMPHATIC",
    "VH_F_skeletal_system": "BONE",
    "VH_F_lower_limb": "LIGAMENT",
}
KNEE_BONE = re.compile(r"femur|tibia|fibula|patella|condyle|intercondylar")


@dataclass(frozen=True)
class HraNode:
    node: str
    name: str
    laterality: str
    key: str
    fma: str
    uberon: str
    crosswalk: str
    method: str
    group: str
    system: str
    side_from_position: bool


# Sufijo con la abreviatura de las parcelaciones de FMA: «Planum polare (PP)», «(PHa)».
ABBREVIATION = re.compile(r"\s*\([A-Z]{1,5}[a-z]?\)\s*$")


def normalize(text: str, suffix: bool = True) -> str:
    """Minúsculas, sin guiones ni signos; con ``suffix=False``, también sin el sufijo con la
    abreviatura de las parcelaciones de FMA («Planum polare (PP)»)."""
    if not suffix:
        text = ABBREVIATION.sub("", text)
    lowered = text.lower().replace("_", " ").replace("-", " ")
    lowered = re.sub(r"[^a-z0-9 ]", " ", lowered)
    return re.sub(r"\s+", " ", lowered).strip()


def fma_concept(ontology: Ontology, value: str) -> str | None:
    """``FMA:57991`` → el concepto de FMA 5.1.0 con ese número (``FMA57991``)."""
    match = re.fullmatch(r"FMA:?(\d+)", value.strip())
    if not match:
        return None
    number = int(match.group(1))
    for candidate in (f"FMA{number}", f"FMA{number:07d}"):
        if candidate in ontology.classes:
            return candidate
    return None


class FmaIndex:
    """Conceptos de FMA por su etiqueta o sinónimo normalizados (solo coincidencias únicas)."""

    def __init__(self, ontology: Ontology):
        self.ontology = ontology
        # Por orden de preferencia: etiquetas y sinónimos tal cual y luego sin el sufijo.
        self.tables: list[dict[str, set[str]]] = [defaultdict(set) for _ in range(4)]
        self.children: dict[str, set[str]] = defaultdict(set)
        for concept, fma_class in ontology.classes.items():
            for position, suffix in ((0, True), (2, False)):
                if fma_class.label:
                    self.tables[position][normalize(fma_class.label, suffix)].add(concept)
                for synonym in fma_class.synonyms:
                    self.tables[position + 1][normalize(synonym, suffix)].add(concept)
            for parent in fma_class.parents:
                self.children[parent].add(concept)

    def find(self, text: str) -> str | None:
        """El único concepto con esa etiqueta o ese sinónimo (en la primera tabla que lo
        tenga); None si no hay ninguno o hay varios."""
        key = normalize(text)
        if not key:
            return None
        for table in self.tables:
            found = table.get(key)
            if found:
                return next(iter(found)) if len(found) == 1 else None
        return None

    def generic(self, concept: str) -> tuple[str, bool]:
        """(estructura genérica, si se le quitó el lado)."""
        if concept in STERNUM_PARTS:
            return STERNUM, False
        label = self.ontology.label(concept)
        if not SIDE_WORD.search(label):
            return concept, False
        target = normalize(SIDE_WORD.sub("", label))
        for parent in self.ontology.parents(concept):
            if normalize(self.ontology.label(parent)) == target:
                return parent, True
        return concept, False

    def lateral_classes(self, concept: str) -> bool:
        """Si FMA tiene clases con lado de la estructura («Left putamen», «Right putamen»)."""
        target = normalize(self.ontology.label(concept))
        sides = set()
        for child in self.children.get(concept, ()):
            label = self.ontology.label(child)
            side = SIDE_WORD.search(label)
            if side and normalize(SIDE_WORD.sub("", label)) == target:
                sides.add(side.group(1).lower())
        return {"left", "right"} <= sides


def read_crosswalk(path: Path) -> dict[str, dict[str, str]]:
    """Filas del crosswalk (``node_name,OntologyID,label``) por el nombre del nodo."""
    with path.open(encoding="utf-8-sig", newline="") as handle:
        return {
            row["node_name"].strip(): {
                "id": (row.get("OntologyID") or "").strip(),
                "label": (row.get("label") or "").strip(),
            }
            for row in csv.DictReader(handle)
        }


def side_tokens(node: str) -> str:
    sides = {SIDE_TOKENS[t] for t in node.split("_") if t in SIDE_TOKENS}
    return next(iter(sides)) if len(sides) == 1 else "MIDLINE"


def base_name(node: str) -> str:
    """El nombre sin las marcas de lado (para emparejar los homólogos)."""
    return "_".join(t for t in node.split("_") if t not in SIDE_TOKENS)


def name_candidates(node: str) -> list[str]:
    """Textos para buscar el nombre del nodo en FMA: sin prefijo, sin las marcas «L» y «R» ni
    los índices finales («_a», «_1», «segment1»); y además sin «left» ni «right»."""
    tokens = [t for t in PREFIX.sub("", node).split("_") if t not in ("L", "R")]
    while tokens and re.fullmatch(r"[a-z]|\d+", tokens[-1]):
        tokens.pop()
    if tokens:
        tokens[-1] = re.sub(r"(?<=[a-z])\d+$", "", tokens[-1])
    with_side = " ".join(tokens)
    without_side = " ".join(t for t in tokens if t not in ("left", "right"))
    return list(dict.fromkeys(v for v in (with_side, without_side) if v))


def exclusion(node: GlbNode) -> str | None:
    for component, reason in EXCLUDED_COMPONENTS.items():
        if node.name == component or component in node.path:
            return reason
    if LANDMARK.search(node.name):
        return "landmark"
    return None


class Identifier:
    """Concepto de cada nodo con las reglas a-f del módulo."""

    def __init__(
        self,
        ontology: Ontology,
        uberon: Uberon,
        crosswalk: dict[str, dict[str, str]],
    ):
        self.ontology = ontology
        self.index = FmaIndex(ontology)
        self.uberon = uberon
        self.crosswalk = crosswalk

    def from_crosswalk(self, node: str) -> tuple[str, str, str] | None:
        """(clave, concepto de FMA o '', método) según la fila del crosswalk, o None."""
        row = self.crosswalk.get(node)
        if row is None or not row["id"]:
            return None
        value = row["id"]
        if node in CORRECTIONS:
            expected, concept, _ = CORRECTIONS[node]
            if value != expected:
                raise ValueError(
                    f"{node}: el crosswalk ya no dice {expected} sino {value}; revisa CORRECTIONS."
                )
            return concept, concept, "correction"
        if value.startswith("FMA"):
            concept = fma_concept(self.ontology, value)
            return (concept, concept, "crosswalk_fma") if concept else None
        if not value.startswith("UBERON:"):
            return None
        candidates = sorted(
            {
                c
                for c in (fma_concept(self.ontology, x) for x in self.uberon.fma.get(value, ()))
                if c
            }
        )
        if len(candidates) > 1:
            labels = {normalize(row["label"]), normalize(self.uberon.labels.get(value, ""))}
            candidates = [c for c in candidates if normalize(self.ontology.label(c)) in labels]
        if len(candidates) == 1:
            return candidates[0], candidates[0], "uberon_fma"
        for text in (row["label"], self.uberon.labels.get(value, "")):
            concept = self.index.find(text)
            if concept:
                return concept, concept, "label"
        if value in EQUIVALENCES:
            concept = EQUIVALENCES[value][0]
            return concept, concept, "equivalence"
        return value, "", "uberon"

    def from_name(self, node: str) -> tuple[str, str, str] | None:
        if base_name(node) in NAME_REJECTED:
            return None
        for text in name_candidates(node):
            concept = self.index.find(NAME_ALIASES.get(text, text))
            if concept:
                return concept, concept, "name"
        return None


def _lineage(ontology: Ontology, concept: str) -> str:
    return " | ".join(
        sorted(ontology.label(a).strip().lower() for a in fma_ancestors(ontology, concept))
    )


def classify(ontology: Ontology, concept: str, english: str, node: GlbNode) -> str:
    """Grupo de la estructura: el componente del HRA y, si no decide, las reglas del cuerpo."""
    system = node.path[1] if len(node.path) > 1 else node.name
    own = english.lower()
    if "VH_F_mammary_gland" in node.path:
        return "BREAST"
    if "Allen_brain" in node.path:
        return "CNS"
    if system == "VH_F_reproductive_system":
        return "GENITAL_FEMALE"
    if system == "VH_F_integumentary_system":
        return "SKIN"
    if system == "VH_F_skeletal_system":
        if re.search(r"intervertebral dis[ck]|nucleus pulposus|intervertebral joint", own):
            return "INTERVERTEBRAL_DISC"
        return "BONE"
    if (
        system == "VH_F_lower_limb"
        and KNEE_BONE.search(own)
        and not re.search(r"ligament|cartilage|tendon|muscle|meniscus|disk", own)
    ):
        return "BONE"
    if concept in OVERRIDES:
        return OVERRIDES[concept]
    lineage = _lineage(ontology, concept) if concept.startswith("FMA") else ""
    group = _rule_group(own, lineage)
    if group is None and concept.startswith("FMA"):
        for prop in PART_OF_PROPERTIES:
            for whole in ontology.related(concept, prop):
                group = _rule_group(ontology.label(whole).strip().lower(), "")
                if group:
                    break
            if group:
                break
    if group == "GENITAL":
        group = "GENITAL_FEMALE"
    if group == "HEART" and "VH_F_heart" not in node.path:
        group = None  # «valve» también es la válvula ileocecal
    if "VH_F_eyes" in node.path and group not in ("ARTERY", "VEIN", "NERVE", "MUSCLE"):
        return "SENSE"
    # En las vísceras, el sistema del HRA decide (su músculo liso, sus ligamentos peritoneales);
    # sus vasos están en el sistema circulatorio del HRA.
    if system == "VH_F_digestive_system" and group != "LYMPHATIC":
        return "DIGESTIVE"
    if system in ("VH_F_urinary_system", "VH_F_respiratory_system"):
        return SYSTEM_GROUPS[system]
    return group or SYSTEM_GROUPS.get(system, "DIGESTIVE")


def build_nodes(
    glb_nodes: list[GlbNode],
    ontology: Ontology,
    uberon: Uberon,
    crosswalk: dict[str, dict[str, str]],
    existing: frozenset[str] = frozenset(),
) -> tuple[list[HraNode], dict[str, str], list[str], list[dict[str, str]]]:
    """(nodos mapeados, excluidos con su motivo, nodos de contexto, correcciones aplicadas).

    ``existing`` son las estructuras que el proyecto ya tiene: una clase con lado que ya es una
    estructura propia («Left coronary artery» de BodyParts3D) se reutiliza tal cual, sin pasar a
    su clase genérica."""
    identifier = Identifier(ontology, uberon, crosswalk)
    index = identifier.index
    by_name = {node.name: node for node in glb_nodes}
    unknown = sorted(set(crosswalk) - set(by_name))
    if unknown:
        raise ValueError(f"El crosswalk nombra nodos que el GLB no tiene: {unknown[:10]}.")
    for node in CORRECTIONS:
        if node not in by_name:
            raise ValueError(f"CORRECTIONS nombra un nodo que el GLB no tiene: {node}.")

    excluded: dict[str, str] = {}
    meshes: list[GlbNode] = []
    for node in glb_nodes:
        if not node.has_mesh:
            continue
        reason = exclusion(node)
        if reason:
            excluded[node.name] = reason
        else:
            meshes.append(node)

    # Conceptos de los grupos con fila en el crosswalk (para las zonas de un tejido).
    groups: dict[str, tuple[str, str, str]] = {}
    for node in glb_nodes:
        if not node.has_mesh:
            found = identifier.from_crosswalk(node.name)
            if found:
                groups[node.name] = found

    def has_id(name: str) -> bool:
        return bool(crosswalk.get(name, {}).get("id"))

    for name in CONTEXT_OVERRIDES:
        if name not in by_name:
            raise ValueError(f"CONTEXT_OVERRIDES nombra un nodo que el GLB no tiene: {name}.")
    found: dict[str, tuple[str, str, str]] = {}
    for node in meshes:
        if node.name in CONTEXT_OVERRIDES:
            continue
        result = (
            identifier.from_crosswalk(node.name)
            if has_id(node.name)
            else identifier.from_name(node.name)
        )
        if result:
            found[node.name] = result
    # Homólogos del otro lado y zonas de un grupo, para los nodos sin fila en el crosswalk.
    by_base: dict[str, list[str]] = defaultdict(list)
    for node in meshes:
        by_base[base_name(node.name)].append(node.name)
    for node in meshes:
        if node.name in found or has_id(node.name) or node.name in CONTEXT_OVERRIDES:
            continue
        partners = [n for n in by_base[base_name(node.name)] if n != node.name and n in found]
        if partners:
            key, concept, _ = found[partners[0]]
            found[node.name] = (key, concept, "counterpart")
            continue
        for ancestor in reversed(node.path):
            if node.name.startswith(f"{ancestor}_") and ancestor in groups:
                key, concept, _ = groups[ancestor]
                found[node.name] = (key, concept, "group")
                break

    context = sorted(node.name for node in meshes if node.name not in found)
    corrections = [
        {
            "node": node,
            "crosswalk": CORRECTIONS[node][0],
            "fma": CORRECTIONS[node][1],
            "reason": CORRECTIONS[node][2],
        }
        for node in sorted(CORRECTIONS)
        if node in found and found[node][2] == "correction"
    ]

    # Estructura genérica, lado y grupo.
    resolved: dict[str, tuple[str, str, bool]] = {}
    for name, (key, concept, _method) in found.items():
        if concept and concept not in existing:
            generic, stripped = index.generic(concept)
            resolved[name] = (generic, concept, stripped)
        else:
            resolved[name] = (key, concept, False)

    def side_by_position(name: str) -> str:
        node = by_name[name]
        own = side_tokens(name)
        partners = [
            by_name[n]
            for n in by_base[base_name(name)]
            if n != name
            and n in resolved
            and resolved[n][0] == resolved[name][0]
            and side_tokens(n) not in ("MIDLINE", own)
        ]
        x = node.center[0]
        if partners:
            other = partners[0].center[0]
            if abs(x - other) > 1e-6:
                return "LEFT" if x > other else "RIGHT"
        if abs(x) >= MIDLINE_TOLERANCE:
            return "LEFT" if x > 0 else "RIGHT"
        return own

    nodes: list[HraNode] = []
    for node in meshes:
        if node.name not in resolved:
            continue
        key, concept, stripped = resolved[node.name]
        _, _, method = found[node.name]
        uberon_term = ""
        row = crosswalk.get(node.name)
        if row and row["id"].startswith("UBERON:"):
            uberon_term = row["id"]
        if key.startswith("FMA"):
            english = ontology.label(key).strip()
        else:
            english = uberon.labels.get(key, "") or (row or {}).get("label", "")
        english = english[0].upper() + english[1:] if english else node.name
        own_side = side_tokens(node.name)
        laterality = "MIDLINE"
        moved = False
        if not SIDE_WORD.search(english):
            if stripped or own_side != "MIDLINE":
                laterality = side_by_position(node.name)
                moved = own_side not in ("MIDLINE", laterality)
            elif key.startswith("FMA") and index.lateral_classes(key):
                # Estructura par en FMA modelada una sola vez: el lado lo da su posición, si la
                # malla está entera a un lado de la línea media.
                low, high = node.x_range
                if low > 0 or high < 0:
                    laterality = "LEFT" if low > 0 else "RIGHT"
        nodes.append(
            HraNode(
                node=node.name,
                name=english,
                laterality=laterality,
                key=key,
                fma=key if key.startswith("FMA") else "",
                uberon=uberon_term,
                crosswalk=(row or {}).get("id", ""),
                method=method,
                group=classify(ontology, key, english, node),
                system=node.path[1] if len(node.path) > 1 else node.name,
                side_from_position=moved,
            )
        )

    # Las dos mitades de una estructura impar (sin clases con lado en FMA y cuyas mallas de los
    # dos lados se tocan en la línea media) son una sola estructura sin lado.
    by_key: dict[str, list[int]] = defaultdict(list)
    for position, item in enumerate(nodes):
        by_key[item.key].append(position)
    for key, positions in by_key.items():
        sides = {nodes[p].laterality for p in positions}
        if not {"LEFT", "RIGHT"} <= sides or (key.startswith("FMA") and index.lateral_classes(key)):
            continue
        left = [by_name[nodes[p].node].x_range for p in positions if nodes[p].laterality == "LEFT"]
        right = [
            by_name[nodes[p].node].x_range for p in positions if nodes[p].laterality == "RIGHT"
        ]
        if min(low for low, _ in left) - max(high for _, high in right) <= 0:
            for p in positions:
                item = nodes[p]
                nodes[p] = HraNode(
                    **{**item.__dict__, "laterality": "MIDLINE", "side_from_position": False}
                )
    return sorted(nodes, key=lambda n: n.node), dict(sorted(excluded.items())), context, corrections
