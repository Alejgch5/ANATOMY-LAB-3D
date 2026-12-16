"""Extrae de FMA 5.1.0 las relaciones entre las estructuras curadas del proyecto (ADR 0036).

    python manage.py extract_fma_relations --source /ruta/a/fma.owl

``fma.owl`` es el archivo de la versión 5.1.0 del servidor oficial
(http://sig.biostr.washington.edu/share/downloads/fma/release/latest/fma.owl). No se versiona
(208 MB): se comprueba con su suma SHA-256 antes de leerlo. Escribe
``apps/anatomy/data/fma/fma_relations.json``, que versiona el resultado y lo usa
``import_fma_relations``. Las estructuras son las de los archivos de curación
(``*_structures.json``) de BodyParts3D, Z-Anatomy y el Human Reference Atlas que tienen concepto
FMA.
"""

import json
import re
from collections import Counter
from pathlib import Path
from typing import Any

from django.core.management.base import BaseCommand, CommandError

from ...fma.mapping import PROPERTIES, relations_document
from ...fma.owl import Ontology, OntologyError, read_ontology
from ...fma.release import FMA_RELEASE
from ...rules import relationship_errors

DATA = Path(__file__).resolve().parents[2] / "data"
CURATION_DIR = DATA / "bodyparts3d"
# Curación de las estructuras de cada fuente: BodyParts3D (ADR 0037), Z-Anatomy (ADR 0038) y
# el Human Reference Atlas (ADR 0039).
CURATION_DIRS = (CURATION_DIR, DATA / "z_anatomy", DATA / "hra")
RELATIONS_FILE = DATA / "fma" / "fma_relations.json"


def curated_types(directories: tuple[Path, ...] = CURATION_DIRS) -> dict[str, str]:
    """Tipo de estructura de cada concepto FMA curado (los que no tienen concepto propio, fuera)."""
    types: dict[str, str] = {}
    for directory in directories:
        for path in sorted(directory.glob("*_structures.json")):
            for entry in json.loads(path.read_text(encoding="utf-8"))["structures"]:
                if entry.get("fma"):
                    types.setdefault(entry["fma"], entry["type"])
    return types


def curated_concepts(directories: tuple[Path, ...] = CURATION_DIRS) -> set[str]:
    return set(curated_types(directories))


def nerve_type(label: str) -> str:
    """Tipo de un nervio con nombre que se incorpora desde FMA, por su etiqueta."""
    if re.search(r"\bplexus\b", label, re.IGNORECASE):
        return "PLEXUS"
    if re.search(r"\bganglion\b", label, re.IGNORECASE):
        return "GANGLION"
    return "NERVE"


def type_checker(types: dict[str, str], ontology: Ontology):
    """Motivo por el que la regla del proyecto no admite la relación (vacío si la admite)."""

    def check(type_code: str, source: str, target: str) -> str:
        def type_of(concept: str) -> str:
            return types.get(concept) or nerve_type(ontology.label(concept))

        modality = "VENOUS" if type_code == "DRAINS_TO" else ""
        errors = relationship_errors(type_code, type_of(source), type_of(target), modality)
        return "; ".join(str(message) for message in errors.values())

    return check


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
        types = curated_types()
        structures = set(types)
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
        document = relations_document(
            ontology, structures, FMA_RELEASE, type_checker(types, ontology)
        )
        for entry in document["fma_structures"]:
            entry["type"] = nerve_type(entry["label"])
        output: Path = options["output"]
        output.parent.mkdir(parents=True, exist_ok=True)
        output.write_text(
            json.dumps(document, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
        )
        by_type = Counter(entry["type"] for entry in document["relationships"])
        summary = ", ".join(f"{count} {code}" for code, count in sorted(by_type.items()))
        self.stdout.write(
            self.style.SUCCESS(
                f"FMA {ontology.version}: {len(document['relationships'])} relaciones entre "
                f"{len(structures)} estructuras ({summary}); {len(document['excluded'])} "
                f"excluidas; {len(document['fma_structures'])} nervios con nombre añadidos; "
                f"{len(document['missing_in_fma'])} estructuras sin clase en FMA. Archivo: "
                f"{output}."
            )
        )
