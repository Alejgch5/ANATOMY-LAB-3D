"""Inventario y curación del cuerpo femenino del Human Reference Atlas (Fase 6, ADR 0039).

    python manage.py curate_hra --hra <carpeta> --uberon <graph.nt> --fma <fma.owl> \\
        --z-anatomy <carpeta>

- ``--hra``: la carpeta de la versión v1.10 del conjunto «united-female», con
  ``assets/3d-vh-f-united.glb``, ``assets/crosswalk.csv`` y ``graph.json`` tal como los publica
  el CDN del HRA.
- ``--uberon``: el ``graph.nt`` de la copia de Uberon v20261105 que publica el HRA.
- ``--fma``: el ``fma.owl`` de FMA 5.1.0 verificado.
- ``--z-anatomy``: una copia del repositorio de Z-Anatomy en la revisión fijada (por la
  traducción española de ``TA2.csv``).

Comprueba las sumas SHA-256 de todo lo que lee y escribe, en apps/anatomy/data/hra/:
``hra_nodes.json`` (cada malla que entra, con su estructura, su lado y su grupo; las de contexto
y las excluidas, con su motivo; entrada de ``generate:hra``) y ``hra_structures.json`` (la
curación de las estructuras que el proyecto aún no tiene, pendiente de revisión).
"""

import json
from pathlib import Path
from typing import Any

from django.core.management.base import BaseCommand, CommandError

from ...bodyparts3d.body import PART_OF_PROPERTIES
from ...fma.owl import OntologyError, read_ontology, sha256_of
from ...fma.release import FMA_RELEASE
from ...hra.curation import build_structures
from ...hra.glb import GlbError, read_glb_nodes
from ...hra.inventory import (
    CONTEXT_OVERRIDES,
    CONTEXT_REASON,
    EQUIVALENCES,
    EXCLUSION_REASONS,
    METHODS,
    NAME_REJECTED,
    build_nodes,
    classify,
    read_crosswalk,
)
from ...hra.source import HRA
from ...hra.uberon import UberonError, read_uberon
from ...zanatomy.source import Z_ANATOMY
from ...zanatomy.ta2 import read_ta2

DATA = Path(__file__).resolve().parents[2] / "data"
OUTPUT = DATA / "hra"
NODES_FILE = OUTPUT / "hra_nodes.json"
STRUCTURES_FILE = OUTPUT / "hra_structures.json"
NAMES_FILE = OUTPUT / "hra_names_es.json"
EXISTING_FILES = (
    DATA / "bodyparts3d" / "skeleton_structures.json",
    DATA / "bodyparts3d" / "body_structures.json",
    DATA / "z_anatomy" / "z_anatomy_structures.json",
)
NOTICE = (
    "Generado por python manage.py curate_hra (ADR 0039). No editar a mano: para cambiar algo, "
    "cambia las reglas de apps/anatomy/hra o hra_names_es.json y regenera."
)
FILES = {
    "3d-vh-f-united.glb": Path("assets/3d-vh-f-united.glb"),
    "crosswalk.csv": Path("assets/crosswalk.csv"),
    "graph.json": Path("graph.json"),
}


def _verify(path: Path, expected: str) -> None:
    if not path.is_file():
        raise CommandError(f"No existe {path}.")
    actual = sha256_of(path)
    if actual != expected:
        raise CommandError(
            f"{path.name}: la suma SHA-256 no coincide con la verificada ({actual} ≠ {expected})."
        )


def existing_keys() -> set[str]:
    """Estructuras que ya curan BodyParts3D 4.0 y Z-Anatomy, y los nervios de FMA."""
    keys: set[str] = set()
    for path in EXISTING_FILES:
        keys |= {e["key"] for e in json.loads(path.read_text(encoding="utf-8"))["structures"]}
    relations = json.loads((DATA / "fma" / "fma_relations.json").read_text(encoding="utf-8"))
    return keys | {entry["fma"] for entry in relations["fma_structures"]}


class Command(BaseCommand):
    help = "Genera el inventario y la curación del cuerpo femenino del HRA (ADR 0039)."

    def add_arguments(self, parser) -> None:
        parser.add_argument("--hra", required=True, type=Path, help="Carpeta de la versión v1.10.")
        parser.add_argument("--uberon", required=True, type=Path, help="graph.nt de Uberon.")
        parser.add_argument("--fma", required=True, type=Path, help="Ruta de fma.owl (5.1.0).")
        parser.add_argument(
            "--z-anatomy", required=True, type=Path, help="Copia del repositorio de Z-Anatomy."
        )

    def handle(self, *args: Any, **options: Any) -> None:
        folder: Path = options["hra"]
        for name, relative in FILES.items():
            _verify(folder / relative, HRA["files"][name]["sha256"])
        _verify(options["z_anatomy"] / "TA2.csv", Z_ANATOMY["files"]["TA2.csv"]["sha256"])
        try:
            glb_nodes = read_glb_nodes(
                folder / FILES["3d-vh-f-united.glb"], HRA["files"]["3d-vh-f-united.glb"]["sha256"]
            )
            uberon = read_uberon(options["uberon"], HRA["uberon"]["sha256"])
            ontology = read_ontology(options["fma"], FMA_RELEASE["sha256"], PART_OF_PROPERTIES)
        except (GlbError, UberonError, OntologyError) as exc:
            raise CommandError(str(exc)) from exc

        crosswalk = read_crosswalk(folder / FILES["crosswalk.csv"])
        existing = existing_keys()
        try:
            nodes, excluded, context, corrections = build_nodes(
                glb_nodes, ontology, uberon, crosswalk, frozenset(existing)
            )
        except ValueError as exc:
            raise CommandError(str(exc)) from exc
        by_name = {node.name: node for node in glb_nodes}
        names_es = json.loads(NAMES_FILE.read_text(encoding="utf-8"))["names"]
        terms = read_ta2(options["z_anatomy"] / "TA2.csv")
        try:
            structures = build_structures(
                nodes, by_name, existing, ontology, uberon, terms, names_es
            )
        except ValueError as exc:
            raise CommandError(str(exc)) from exc
        unused = sorted(set(names_es) - {entry["key"] for entry in structures})
        if unused:
            raise CommandError(f"hra_names_es.json tiene nombres que no se usan: {unused}.")

        OUTPUT.mkdir(parents=True, exist_ok=True)
        NODES_FILE.write_text(
            json.dumps(
                {
                    "_aviso": NOTICE,
                    "source": HRA,
                    "methods": METHODS,
                    "corrections": corrections,
                    "equivalences": {
                        k: {"fma": v[0], "reason": v[1]} for k, v in EQUIVALENCES.items()
                    },
                    "name_rejected": NAME_REJECTED,
                    "exclusion_reasons": EXCLUSION_REASONS,
                    "excluded": excluded,
                    "context_reason": CONTEXT_REASON,
                    "context": [
                        {
                            "node": name,
                            "group": classify(ontology, "", name, by_name[name]),
                            "reason": CONTEXT_OVERRIDES.get(name, ""),
                        }
                        for name in context
                    ],
                    "nodes": [node.__dict__ for node in nodes],
                },
                ensure_ascii=False,
                indent=2,
            )
            + "\n",
            encoding="utf-8",
        )
        STRUCTURES_FILE.write_text(
            json.dumps({"_aviso": NOTICE, "structures": structures}, ensure_ascii=False, indent=2)
            + "\n",
            encoding="utf-8",
        )
        reused = len({node.key for node in nodes} & existing)
        proposed = sum(1 for s in structures if s["names"]["es"]["source"] != "Z-Anatomy (TA2)")
        self.stdout.write(
            self.style.SUCCESS(
                f"HRA: {len(nodes)} mallas mapeadas, {len(context)} de contexto y {len(excluded)} "
                f"excluidas; {reused} estructuras que ya existen y {len(structures)} nuevas "
                f"({proposed} con nombre español propuesto); {len(corrections)} correcciones del "
                "crosswalk."
            )
        )
