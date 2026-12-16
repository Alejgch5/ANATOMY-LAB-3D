"""Inventario y curación de todas las mallas de BodyParts3D 4.0 (ADR 0037).

    python manage.py curate_bodyparts3d_body --source <carpeta de BodyParts3D> --fma <fma.owl>

La carpeta contiene, tal como se descargan del archivo oficial, ``isa_BP3D_4.0_obj_99.zip``,
``isa_inclusion_relation_list.txt`` e ``isa_element_parts.txt`` (las sumas SHA-256 verificadas
están en ``skeleton_model.json``); ``fma.owl`` es FMA 5.1.0 (ADR 0036). Escribe en
``apps/anatomy/data/bodyparts3d/``:

- ``body_nodes.json``: cada malla con su concepto, su estructura genérica, su lado y su grupo.
  Lo lee la tubería de activos (``generate:body``) para crear el modelo.
- ``body_structures.json``: la curación de las estructuras que no son del esqueleto (tipo, capa,
  sistemas, regiones, nombres y descripción), PROPUESTA pendiente de revisión académica. Los
  nombres en español salen de ``body_names_es.json``.
"""

import hashlib
import json
import zipfile
from pathlib import Path
from typing import Any

from django.core.management.base import BaseCommand, CommandError

from ...bodyparts3d.body import EXCLUDED, PART_OF_PROPERTIES, BodyInventory
from ...bodyparts3d.curation import build_structures
from ...bodyparts3d.lists import read_lists
from ...fma.owl import OntologyError, read_ontology
from ...fma.release import FMA_RELEASE

DATA = Path(__file__).resolve().parents[2] / "data" / "bodyparts3d"
SKELETON_MODEL = DATA / "skeleton_model.json"
NAMES_FILE = DATA / "body_names_es.json"
NODES_FILE = DATA / "body_nodes.json"
STRUCTURES_FILE = DATA / "body_structures.json"
ZIP_NAME = "isa_BP3D_4.0_obj_99.zip"
LISTS = ("isa_inclusion_relation_list.txt", "isa_element_parts.txt")

NODES_NOTICE = (
    "Generado por «python manage.py curate_bodyparts3d_body» desde BodyParts3D 4.0 (CC BY 4.0) "
    "y FMA 5.1.0 (CC BY 4.0). No editar a mano: las reglas están en apps/anatomy/bodyparts3d "
    "(ADR 0037)."
)
STRUCTURES_NOTICE = (
    "PROPUESTA del proyecto preparada con ayuda de IA, pendiente de revisión académica (ADR "
    "0025, 0032 y 0037). Generado por «python manage.py curate_bodyparts3d_body»: los conceptos "
    "y las mallas proceden de BodyParts3D 4.0 (CC BY 4.0); los nombres ingleses, de FMA 5.1.0 "
    "(CC BY 4.0); los nombres en español (body_names_es.json), el tipo, la capa, los sistemas, "
    "las regiones y las descripciones de plantilla son curación del proyecto. Sin nombres "
    "latinos hasta resolver la licencia de la terminología."
)


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1 << 20), b""):
            digest.update(chunk)
    return digest.hexdigest()


def header_names(zip_path: Path) -> dict[str, str]:
    """Nombre inglés de la cabecera de cada OBJ («# English name : ...»), si lo trae."""
    names: dict[str, str] = {}
    with zipfile.ZipFile(zip_path) as archive:
        for info in archive.infolist():
            if not info.filename.endswith(".obj"):
                continue
            with archive.open(info) as handle:
                head = handle.read(2048).decode("utf-8", "replace")
            for line in head.split("\n"):
                if line.startswith("# English name :"):
                    value = line.split(":", 1)[1].strip()
                    if value:
                        names[info.filename.rsplit("/", 1)[-1].removesuffix(".obj")] = value
    return names


def write_json(path: Path, data: Any) -> None:
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


class Command(BaseCommand):
    help = "Inventario y curación de todas las mallas de BodyParts3D 4.0 (ADR 0037)."

    def add_arguments(self, parser) -> None:
        parser.add_argument("--source", required=True, type=Path, help="Carpeta de BodyParts3D.")
        parser.add_argument("--fma", required=True, type=Path, help="Ruta de fma.owl (5.1.0).")

    def handle(self, *args: Any, **options: Any) -> None:
        source: Path = options["source"]
        bodyparts3d = json.loads(SKELETON_MODEL.read_text(encoding="utf-8"))["source"]
        for name in (ZIP_NAME, *LISTS):
            path = source / name
            if not path.exists():
                raise CommandError(f"Falta {name} en {source}.")
            expected = bodyparts3d["files"][name]["sha256"]
            if sha256_file(path) != expected:
                raise CommandError(f"{name}: la suma SHA-256 no coincide con la verificada.")
        try:
            ontology = read_ontology(options["fma"], FMA_RELEASE["sha256"], PART_OF_PROPERTIES)
        except OntologyError as exc:
            raise CommandError(str(exc)) from exc

        lists = read_lists(*((source / name).read_text(encoding="utf-8") for name in LISTS))
        inventory = BodyInventory(lists, ontology, header_names(source / ZIP_NAME))
        try:
            nodes = inventory.nodes()
            names_es = json.loads(NAMES_FILE.read_text(encoding="utf-8"))["names"]
            structures = build_structures(nodes, ontology, names_es, lists.names)
        except ValueError as exc:
            raise CommandError(str(exc)) from exc

        write_json(
            NODES_FILE,
            {
                "_aviso": NODES_NOTICE,
                "source": {
                    "bodyparts3d": {
                        key: bodyparts3d[key]
                        for key in ("name", "release", "license", "attribution", "files")
                    },
                    "fma": {key: FMA_RELEASE[key] for key in ("version", "sha256", "license")},
                },
                "excluded": EXCLUDED,
                "nodes": [
                    {
                        "node": node.node,
                        "fma": node.concept,
                        "name": node.name,
                        "generic_fma": node.generic,
                        "generic_name": node.generic_name,
                        "laterality": node.laterality,
                        "group": node.group,
                    }
                    for node in nodes
                ],
            },
        )
        write_json(STRUCTURES_FILE, {"_aviso": STRUCTURES_NOTICE, "structures": structures})
        self.stdout.write(
            self.style.SUCCESS(
                f"BodyParts3D 4.0: {len(nodes)} mallas ({len(EXCLUDED)} excluidas) y "
                f"{len(structures)} estructuras nuevas curadas (el esqueleto tiene las suyas)."
            )
        )
