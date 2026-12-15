"""Curación de las estructuras de Z-Anatomy que no vienen de BodyParts3D 4.0 (ADR 0038).

Es una PROPUESTA pendiente de revisión académica (ADR 0025 y 0032), con las mismas reglas que el
cuerpo de BodyParts3D (``bodyparts3d.curation``) y estas fuentes:

- **Nombre español:** la traducción de TA2 de Z-Anatomy (Carlos Torres Villar); si no la hay, la
  tabla ``z_anatomy_names_es.json`` (propuesta preparada con ayuda de IA, revisable).
- **Nombre inglés:** la etiqueta de FMA 5.1.0 del concepto; sin concepto, el del objeto de
  Z-Anatomy. **Sin latín:** los términos latinos de TA2 no se usan hasta confirmar su reutilización
  (PRV-0003), como tampoco sus códigos.
- **Tipo, capa, sistemas y descripción:** las reglas del cuerpo, con los tipos propios de lo que
  BodyParts3D no tenía (plexos, nódulos linfáticos, cápsulas articulares...).
- **Regiones:** las de FMA (como el cuerpo) y, si no hay, las colecciones topográficas de
  Z-Anatomy (cabeza, cuello, miembros...).
"""

import re
from collections import Counter
from typing import Any

from ..bodyparts3d import curation as body_curation
from ..bodyparts3d.body import GROUPS, fma_ancestors
from ..fma.owl import Ontology
from .inventory import ZNode
from .ta2 import Ta2Term

# Tipos por el nombre inglés (primera coincidencia), antes de las reglas del cuerpo.
TYPE_BY_NAME: dict[str, tuple[tuple[str, str], ...]] = {
    "NERVE": (
        (r"plexus", "PLEXUS"),
        (r"ganglion|ganglia", "GANGLION"),
    ),
    "LYMPHATIC": ((r"\bnodes?\b", "LYMPH_NODE"),),
    "LIGAMENT": (
        (r"meniscus|articular dis[ck]|labrum|cartilage", "CARTILAGE"),
        (r"capsule", "MEMBRANE"),
        (r"bursa|sheath", "SPACE"),
    ),
    "BONE": ((r"sinus|cells of", "SPACE"),),
    "CNS": (
        (r"dura|falx|tentorium|arachnoid|pia mater", "MEMBRANE"),
        (r"plexus", "TISSUE"),
        (r"root|cauda equina|nerve", "NERVE"),
    ),
}

ES_SOURCE_TA2 = "Z-Anatomy (TA2)"
ES_SOURCE_PROPOSAL = "Propuesta del proyecto"


def structure_type(group: str, name: str) -> str:
    lowered = name.lower()
    for pattern, type_code in TYPE_BY_NAME.get(group, ()):
        if re.search(pattern, lowered):
            return type_code
    return body_curation.structure_type(group, name)


def build_structures(
    nodes: list[ZNode],
    existing: set[str],
    ontology: Ontology,
    terms: dict[str, Ta2Term],
    names_es: dict[str, dict[str, Any]],
    nerve_names: dict[str, dict[str, Any]] | None = None,
) -> list[dict[str, Any]]:
    """Entradas de las estructuras nuevas (las claves que no están en ``existing``).

    ``nerve_names`` son los nombres españoles que el proyecto ya da a los nervios de FMA sin
    modelo 3D (``fma_structures_es.json``): se conservan, con el de TA2 como sinónimo, para que
    el nombre no dependa del orden de importación.
    """
    nerve_names = nerve_names or {}
    by_key: dict[str, list[ZNode]] = {}
    for node in nodes:
        if node.key not in existing:
            by_key.setdefault(node.key, []).append(node)
    entries = []
    missing = []
    for key, members in sorted(by_key.items()):
        group = Counter(node.group for node in members).most_common(1)[0][0]
        first = members[0]
        term = terms.get(first.term.lower()) if first.term else None
        label = ontology.label(first.fma).strip() if first.fma else ""
        english = label or (term.english if term else first.name)
        english = english[0].upper() + english[1:]
        spanish = term.spanish.strip() if term and term.spanish.strip() else ""
        proposal = names_es.get(key)
        if not spanish and not proposal and key not in nerve_names:
            missing.append(f"{key} «{english}»")
            continue
        type_code = structure_type(group, english)
        systems = body_curation.systems_of(group, english)
        ancestors = fma_ancestors(ontology, first.fma) if first.fma else set()
        lineage = " | ".join(sorted(ontology.label(a).strip().lower() for a in ancestors))
        topographic = list(dict.fromkeys(r for node in members for r in node.regions))
        # Las reglas del cuerpo sitúan todo nervio en la cabeza (en BodyParts3D solo había los de
        # la órbita): para los nervios y las meninges de Z-Anatomy deciden sus colecciones.
        if group in ("NERVE", "CNS"):
            regions = topographic
        else:
            regions = body_curation.regions_of(group, english, lineage) or topographic
        sides = {node.laterality for node in members}
        side_in_name = bool(re.search(r"\b(left|right)\b", english, re.IGNORECASE))
        if sides & {"LEFT", "RIGHT"}:
            pairing = "PAIRED"
        else:
            pairing = "" if side_in_name or english.lower().startswith("set of") else "UNPAIRED"
        zanatomy_names = sorted({node.name for node in members} - {english})
        if key in nerve_names:
            known = nerve_names[key]
            synonyms = [
                *known.get("synonyms_es", []),
                *([spanish] if spanish and spanish.lower() != known["es"].lower() else []),
            ]
            spanish_names = {
                "preferred": known["es"],
                "synonyms": list(dict.fromkeys(synonyms)),
                "source": ES_SOURCE_PROPOSAL,
            }
        elif spanish:
            spanish_names = {"preferred": spanish, "synonyms": [], "source": ES_SOURCE_TA2}
        else:
            spanish_names = {
                "preferred": proposal["es"],
                "synonyms": proposal.get("synonyms_es", []),
                "source": ES_SOURCE_PROPOSAL,
            }
        entries.append(
            {
                "key": key,
                "fma": first.fma,
                "group": group,
                "type": type_code,
                "layer": GROUPS[group].layer,
                "names": {
                    "es": {
                        "preferred": spanish_names["preferred"],
                        "synonyms": spanish_names["synonyms"],
                        "abbreviations": [],
                        "obsolete": [],
                        "source": spanish_names["source"],
                    },
                    "en": {
                        "preferred": english,
                        "synonyms": zanatomy_names,
                        "abbreviations": [],
                        "source": "FMA" if label else "Z-Anatomy",
                    },
                },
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
