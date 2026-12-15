"""Extrae de FMA 5.1.0 las relaciones entre las estructuras curadas del proyecto (ADR 0036).

    python manage.py extract_fma_relations --source /ruta/a/fma.owl

``fma.owl`` es el archivo de la versión 5.1.0 del servidor oficial
(http://sig.biostr.washington.edu/share/downloads/fma/release/latest/fma.owl). No se versiona
(208 MB): se comprueba con su suma SHA-256 antes de leerlo. Escribe
``apps/anatomy/data/fma/fma_relations.json``, que versiona el resultado y lo usa
``import_fma_relations``. Las estructuras son las de los archivos de curación de
``apps/anatomy/data/bodyparts3d/*_structures.json`` que tienen concepto FMA.
"""

import json
from pathlib import Path
from typing import Any

from django.core.management.base import BaseCommand, CommandError

from ...fma.mapping import PROPERTIES, relations_document
from ...fma.owl import OntologyError, read_ontology
from ...fma.release import FMA_RELEASE

DATA = Path(__file__).resolve().parents[2] / "data"
CURATION_DIR = DATA / "bodyparts3d"
RELATIONS_FILE = DATA / "fma" / "fma_relations.json"


def curated_concepts(directory: Path = CURATION_DIR) -> set[str]:
    """Conceptos FMA de las estructuras curadas (las que no tienen concepto propio, fuera)."""
    concepts: set[str] = set()
    for path in sorted(directory.glob("*_structures.json")):
        for entry in json.loads(path.read_text(encoding="utf-8"))["structures"]:
            if entry.get("fma"):
                concepts.add(entry["fma"])
    return concepts


class Command(BaseCommand):
    help = "Extrae de FMA 5.1.0 las relaciones entre las estructuras curadas del proyecto."

    def add_arguments(self, parser) -> None:
        parser.add_argument(
            "--source", required=True, type=Path, help="Ruta de fma.owl (FMA 5.1.0)."
        )
        parser.add_argument(
            "--output", type=Path, default=RELATIONS_FILE, help="Archivo JSON de salida."
        )

    def handle(self, *args: Any, **options: Any) -> None:
        structures = curated_concepts()
        if not structures:
            raise CommandError("No hay estructuras curadas con concepto FMA.")
        try:
            ontology = read_ontology(options["source"], FMA_RELEASE["sha256"], PROPERTIES)
        except OntologyError as exc:
            raise CommandError(str(exc)) from exc
        if ontology.version != FMA_RELEASE["version"]:
            raise CommandError(
                f"El archivo declara la versión «{ontology.version}», no la "
                f"{FMA_RELEASE['version']} verificada."
            )
        document = relations_document(ontology, structures, FMA_RELEASE)
        output: Path = options["output"]
        output.parent.mkdir(parents=True, exist_ok=True)
        output.write_text(
            json.dumps(document, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
        )
        self.stdout.write(
            self.style.SUCCESS(
                f"FMA {ontology.version}: {len(document['relationships'])} relaciones entre "
                f"{len(structures)} estructuras ({len(document['excluded'])} excluidas, "
                f"{len(document['missing_in_fma'])} estructuras sin clase en FMA) en {output}."
            )
        )
