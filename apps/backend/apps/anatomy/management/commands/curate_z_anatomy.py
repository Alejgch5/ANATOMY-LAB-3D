"""Inventario y curación del modelo de Z-Anatomy (Fase 6, ADR 0038).

    python manage.py curate_z_anatomy --export <carpeta> --z-anatomy <carpeta> --fma <fma.owl>

- ``--export``: la exportación del modelo (``geometry.bin`` e ``index.json``), hecha con
  Blender por ``tools/asset-pipeline/blender/export_z_anatomy.py``.
- ``--z-anatomy``: una copia del repositorio oficial en la revisión fijada (para ``TA2.csv``).
- ``--fma``: el ``fma.owl`` de FMA 5.1.0 verificado.

Comprueba las sumas SHA-256 de todo lo que lee y escribe, en apps/anatomy/data/z_anatomy/:
``z_anatomy_nodes.json`` (cada objeto que entra, con su estructura, su lado y su grupo, y el
motivo de cada uno que no entra; entrada de ``generate:zanatomy``) y ``z_anatomy_structures.json``
(la curación de las estructuras que no vienen de BodyParts3D 4.0, pendiente de revisión).
"""

import json
from pathlib import Path
from typing import Any

from django.core.management.base import BaseCommand, CommandError

from ...bodyparts3d.body import PART_OF_PROPERTIES
from ...fma.owl import OntologyError, read_ontology, sha256_of
from ...fma.release import FMA_RELEASE
from ...zanatomy.curation import build_structures
from ...zanatomy.inventory import EXCLUSION_REASONS, build_nodes
from ...zanatomy.source import Z_ANATOMY
from ...zanatomy.ta2 import read_ta2

DATA = Path(__file__).resolve().parents[2] / "data"
OUTPUT = DATA / "z_anatomy"
NODES_FILE = OUTPUT / "z_anatomy_nodes.json"
STRUCTURES_FILE = OUTPUT / "z_anatomy_structures.json"
NAMES_FILE = OUTPUT / "z_anatomy_names_es.json"
EXISTING_FILES = (
    DATA / "bodyparts3d" / "skeleton_structures.json",
    DATA / "bodyparts3d" / "body_structures.json",
)
NOTICE = (
    "Generado por python manage.py curate_z_anatomy (ADR 0038). No editar a mano: para cambiar "
    "algo, cambia las reglas de apps/anatomy/zanatomy o z_anatomy_names_es.json y regenera."
)


def _verify(path: Path, expected: dict[str, Any]) -> None:
    if not path.is_file():
        raise CommandError(f"No existe {path}.")
    actual = sha256_of(path)
    if actual != expected["sha256"]:
        raise CommandError(
            f"{path.name}: la suma SHA-256 no coincide con la verificada "
            f"({actual} ≠ {expected['sha256']})."
        )


def nerve_names() -> dict[str, dict[str, Any]]:
    """Nombres españoles que el proyecto ya da a los nervios de FMA sin modelo 3D."""
    path = DATA / "fma" / "fma_structures_es.json"
    return json.loads(path.read_text(encoding="utf-8"))["names"]


def existing_keys() -> set[str]:
    """Estructuras que ya cura BodyParts3D 4.0 (el esqueleto y el cuerpo)."""
    keys: set[str] = set()
    for path in EXISTING_FILES:
        keys |= {e["key"] for e in json.loads(path.read_text(encoding="utf-8"))["structures"]}
    return keys


class Command(BaseCommand):
    help = "Genera el inventario y la curación del modelo de Z-Anatomy (ADR 0038)."

    def add_arguments(self, parser) -> None:
        parser.add_argument("--export", required=True, type=Path, help="Exportación de Blender.")
        parser.add_argument(
            "--z-anatomy", required=True, type=Path, help="Copia del repositorio de Z-Anatomy."
        )
        parser.add_argument("--fma", required=True, type=Path, help="Ruta de fma.owl (5.1.0).")

    def handle(self, *args: Any, **options: Any) -> None:
        export: Path = options["export"]
        for name, expected in Z_ANATOMY["export"]["files"].items():
            _verify(export / name, expected)
        _verify(options["z_anatomy"] / "TA2.csv", Z_ANATOMY["files"]["TA2.csv"])
        try:
            ontology = read_ontology(options["fma"], FMA_RELEASE["sha256"], PART_OF_PROPERTIES)
        except OntologyError as exc:
            raise CommandError(str(exc)) from exc

        objects = json.loads((export / "index.json").read_text(encoding="utf-8"))["objects"]
        terms = read_ta2(options["z_anatomy"] / "TA2.csv")
        nodes, excluded = build_nodes(objects, ontology, terms)
        existing = existing_keys()
        names_es = json.loads(NAMES_FILE.read_text(encoding="utf-8"))["names"]
        try:
            structures = build_structures(nodes, existing, ontology, terms, names_es, nerve_names())
        except ValueError as exc:
            raise CommandError(str(exc)) from exc

        OUTPUT.mkdir(parents=True, exist_ok=True)
        NODES_FILE.write_text(
            json.dumps(
                {
                    "_aviso": NOTICE,
                    "source": Z_ANATOMY,
                    "exclusion_reasons": EXCLUSION_REASONS,
                    "excluded": excluded,
                    "nodes": [{**node.__dict__, "regions": list(node.regions)} for node in nodes],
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
        self.stdout.write(
            self.style.SUCCESS(
                f"Z-Anatomy: {len(nodes)} objetos entran ({len(excluded)} no); "
                f"{reused} estructuras de BodyParts3D 4.0 y {len(structures)} nuevas "
                f"({sum(1 for s in structures if s['names']['es']['source'] != 'Z-Anatomy (TA2)')} "
                "con nombre español propuesto)."
            )
        )
