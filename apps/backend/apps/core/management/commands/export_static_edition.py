"""Exporta el contenido público de la API para la edición estática de la web (ADR 0056).

La edición estática es la web sin servidor: responde a sus propias peticiones a /api/v1 con
estos archivos. Cada respuesta sale de las vistas reales (cliente de pruebas de Django, en el
mismo proceso), así que enseña exactamente lo que serviría el backend. Aparte se guardan los
campos que el navegador necesita para filtrar y buscar como la base de datos (texto de
búsqueda, sistemas, regiones, estructuras padre...), que la API no devuelve.

Solo exporta lo que cualquier visitante anónimo puede leer: nada de cuentas, progreso, cursos
ni pagos. Las URL de los archivos 3D quedan relativas (``modelos/…``) para servirlos junto a
la web.
"""

import json
import shutil
from collections import defaultdict
from collections.abc import Iterator
from pathlib import Path
from typing import Any
from uuid import UUID

from django.core.management.base import BaseCommand, CommandError
from django.test import Client, override_settings
from django.urls import reverse
from django.utils import timezone

from apps.anatomy.choices import NameLanguage
from apps.anatomy.models import (
    AnatomicalRegion,
    PublishedHierarchyEdge,
    PublishedStructure,
    PublishedTerm,
)
from apps.assets.choices import MappingStatus
from apps.assets.models import AnatomicalAsset
from apps.learning.models import PublishedLearningItem
from apps.references.models import BibliographicSource

API = "/api/v1"
FORMAT_VERSION = 1
# Carpeta, junto a la web, de la que el navegador pide los modelos 3D y las imágenes.
ASSETS_BASE_URL = "modelos"
MARKER = "indice.json"
LANGUAGES = ("es", "en")
# El tope de la paginación de la API (apps.core.pagination.StandardPagination).
PAGE_SIZE = 100


def shard_of(structure_id: str, shards: int) -> int:
    """Grupo de fichas de una estructura: los dos primeros dígitos hexadecimales del UUID."""
    return int(structure_id[:2], 16) % shards


class Command(BaseCommand):
    help = (
        "Exporta el contenido público de la API (las mismas vistas) para la edición estática "
        "de la web, sin servidor."
    )

    def add_arguments(self, parser) -> None:
        parser.add_argument("--output", type=Path, required=True, help="Carpeta de salida.")
        parser.add_argument(
            "--shards",
            type=int,
            default=64,
            help="Grupos en que se reparten las fichas de las estructuras (1-256).",
        )

    def handle(self, *args: Any, **options: Any) -> None:
        output: Path = options["output"]
        shards: int = options["shards"]
        if not 1 <= shards <= 256:
            raise CommandError("--shards debe estar entre 1 y 256.")
        self._prepare(output)
        # Caché vacía: sin límites de peticiones (cada vista se consulta miles de veces) ni
        # respuestas guardadas de otra configuración.
        with override_settings(
            CACHES={"default": {"BACKEND": "django.core.cache.backends.dummy.DummyCache"}},
            ANATOMY_ASSETS_BASE_URL=ASSETS_BASE_URL,
            ALLOWED_HOSTS=["testserver"],
        ):
            self.clients = {lang: Client(HTTP_ACCEPT_LANGUAGE=lang) for lang in LANGUAGES}
            counts = self._export(output, shards)
        self._write(
            output / MARKER,
            {
                "format": FORMAT_VERSION,
                "exported_on": timezone.localdate().isoformat(),
                "shards": shards,
                "assets_base_url": ASSETS_BASE_URL,
                "counts": counts,
            },
        )
        summary = ", ".join(f"{name} {count}" for name, count in counts.items())
        self.stdout.write(self.style.SUCCESS(f"Edición estática exportada: {summary}."))

    # --- Peticiones --------------------------------------------------------------------------

    def _get(self, path: str, *, lang: str = "es", status: int = 200) -> Any:
        response = self.clients[lang].get(path)
        if response.status_code != status:
            raise CommandError(f"{path}: {response.status_code} en lugar de {status}.")
        return response.json()

    def _pages(self, path: str) -> list[dict[str, Any]]:
        """Todos los elementos de un listado paginado, en el orden de la API."""
        separator = "&" if "?" in path else "?"
        items: list[dict[str, Any]] = []
        page = 1
        while True:
            data = self._get(f"{path}{separator}page_size={PAGE_SIZE}&page={page}")
            items.extend(data["results"])
            if not data["next"]:
                break
            page += 1
        if len(items) != data["count"]:
            raise CommandError(f"{path}: {len(items)} elementos de {data['count']}.")
        return items

    def _same_in_every_language(self, path: str) -> Any:
        """El contenido público no depende del idioma de la interfaz: se comprueba."""
        payloads = [self._get(path, lang=lang) for lang in LANGUAGES]
        if any(payload != payloads[0] for payload in payloads[1:]):
            raise CommandError(f"{path} cambia con el idioma: la edición estática no lo prevé.")
        return payloads[0]

    # --- Exportación -------------------------------------------------------------------------

    def _export(self, output: Path, shards: int) -> dict[str, int]:
        structures = self._structures()
        cards = self._cards(structures["items"], shards)
        terms = self._terms()
        assets = self._assets()
        activities = self._activities()
        sources = self._sources()

        self._write(output / "estructuras.json", structures)
        # Todos los grupos, también los vacíos: la web pide el de cualquier identificador, y uno
        # que no existe debe ser un 404 de la ficha, no un archivo que falta.
        for shard in range(shards):
            self._write(output / "fichas" / f"{shard:03d}.json", cards.get(shard, {}))
        self._write(output / "terminos.json", terms)
        self._write(output / "activos.json", {"items": assets["items"], "aux": assets["aux"]})
        for asset_id, manifest in assets["manifests"].items():
            self._write(output / "manifiestos" / f"{asset_id}.json", manifest)
        self._write(output / "actividades.json", activities)
        self._write(output / "fuentes.json", sources)
        self._write(output / "catalogos.json", self._catalogs())
        return {
            "structures": len(structures["items"]),
            "terms": len(terms["items"]),
            "assets": len(assets["items"]),
            "manifests": len(assets["manifests"]),
            "activities": len(activities["items"]),
            "sources": len(sources["items"]),
            "card_files": shards,
        }

    def _structures(self) -> dict[str, Any]:
        """Resúmenes en el orden del listado (por nombre) y lo necesario para filtrarlos."""
        items = self._pages(f"{API}/anatomy/structures/")
        parents: dict[str, list[str]] = defaultdict(list)
        for child, parent in PublishedHierarchyEdge.objects.values_list("child_id", "parent_id"):
            parents[str(child)].append(str(parent))
        rows = {
            str(row["structure_id"]): row
            for row in PublishedStructure.objects.values(
                "structure_id",
                "search_text",
                "system_codes",
                "region_codes",
                "structure_type",
                "layer",
                "code",
            )
        }
        if len(rows) != len(items):
            raise CommandError("El listado de estructuras no coincide con las publicadas.")
        aux = []
        for item in items:
            row = rows[item["id"]]
            aux.append(
                [
                    row["search_text"],
                    row["system_codes"],
                    row["region_codes"],
                    row["structure_type"],
                    row["layer"],
                    row["code"],
                    sorted(parents.get(item["id"], [])),
                ]
            )
        return {
            "fields": ["search_text", "systems", "regions", "type", "layer", "code", "parents"],
            "items": items,
            "aux": aux,
        }

    def _cards(self, items: list[dict[str, Any]], shards: int) -> dict[int, dict[str, Any]]:
        """Ficha, relaciones (todas, ordenadas) y activos 3D de cada estructura, por grupos."""
        groups: dict[int, dict[str, Any]] = defaultdict(dict)
        if items:
            self._same_in_every_language(f"{API}/anatomy/structures/{items[0]['id']}/")
        for index, item in enumerate(items, start=1):
            sid = item["id"]
            base = f"{API}/anatomy/structures/{sid}"
            groups[shard_of(sid, shards)][sid] = {
                "card": self._get(f"{base}/"),
                "relations": self._pages(f"{base}/relations/"),
                "assets": self._get(f"{base}/assets/"),
            }
            if index % 250 == 0:
                self.stdout.write(f"  Fichas: {index} de {len(items)}…")
        return dict(groups)

    def _terms(self) -> dict[str, Any]:
        """Glosario completo (orden de la API) con la letra y el texto normalizado de cada uno."""
        items = self._pages(f"{API}/anatomy/terms/")
        rows = list(PublishedTerm.objects.values_list("text", "language", "initial", "normalized"))
        if len(rows) != len(items):
            raise CommandError("El glosario no coincide con los términos publicados.")
        aux = []
        for item, (text, language, initial, normalized) in zip(items, rows, strict=True):
            # La API ordena por el mismo criterio que el modelo: se comprueba fila a fila.
            if (item["text"], item["language"]) != (text, language):
                raise CommandError(f"Glosario desalineado en «{item['text']}».")
            aux.append([initial, normalized])
        return {"fields": ["initial", "normalized"], "items": items, "aux": aux}

    def _assets(self) -> dict[str, Any]:
        items = self._pages(f"{API}/anatomy/assets/")
        verified: dict[str, set[str]] = defaultdict(set)
        for asset_id, structure_id in AnatomicalAsset.objects.filter(
            mappings__status=MappingStatus.VERIFIED
        ).values_list("id", "mappings__structure_id"):
            verified[str(asset_id)].add(str(structure_id))
        rows = {
            str(asset_id): (asset_type, region, layer)
            for asset_id, asset_type, region, layer in AnatomicalAsset.objects.values_list(
                "id", "asset_type", "region_id", "layer"
            )
        }
        aux, manifests = [], {}
        for item in items:
            asset_type, region, layer = rows[item["id"]]
            aux.append([asset_type, region or "", layer, sorted(verified.get(item["id"], ()))])
            if asset_type == "MODEL_3D":
                manifests[item["id"]] = self._get(f"{API}/anatomy/assets/{item['id']}/manifest/")
        return {
            "fields": ["type", "region", "layer", "structures"],
            "items": items,
            "aux": aux,
            "manifests": manifests,
        }

    def _activities(self) -> dict[str, Any]:
        items = self._pages(f"{API}/learning/items/")
        rows = {
            str(row["item_id"]): row
            for row in PublishedLearningItem.objects.values(
                "item_id", "kind", "level", "region_code", "structure_ids", "search_text"
            )
        }
        aux, details = [], {}
        for item in items:
            row = rows[item["id"]]
            aux.append(
                [
                    row["kind"],
                    row["level"],
                    row["region_code"] or "",
                    [str(value) for value in row["structure_ids"]],
                    row["search_text"],
                ]
            )
            path = reverse(f"learning-{row['kind'].lower()}", kwargs={"slug": item["slug"]})
            details[f"{row['kind']}/{item['slug']}"] = self._same_in_every_language(path)
        return {
            "fields": ["kind", "level", "region", "structures", "search_text"],
            "items": items,
            "aux": aux,
            "details": details,
        }

    def _sources(self) -> dict[str, Any]:
        items = self._pages(f"{API}/references/sources/")
        rows = {
            str(source_id): (title, authors, source_type)
            for source_id, title, authors, source_type in BibliographicSource.objects.values_list(
                "id", "title", "authors", "source_type"
            )
        }
        return {
            "fields": ["title", "authors", "type"],
            "items": items,
            "aux": [list(rows[item["id"]]) for item in items],
            "details": {
                item["id"]: self._get(f"{API}/references/sources/{item['id']}/") for item in items
            },
        }

    def _catalogs(self) -> dict[str, Any]:
        missing = f"{API}/anatomy/structures/{UUID(int=0)}/"
        return {
            "systems": self._same_in_every_language(f"{API}/anatomy/systems/"),
            "regions": self._same_in_every_language(f"{API}/anatomy/regions/"),
            # Todas las regiones (código y padre), como las recorre region_with_descendants.
            "region_tree": [
                [code, parent or ""]
                for code, parent in AnatomicalRegion.objects.values_list("code", "parent_id")
            ],
            # Para cada idioma del backend (y sin idioma): el índice de letras del glosario.
            "terms_index": {
                language: self._get(
                    f"{API}/anatomy/terms/index/" + (f"?language={language}" if language else "")
                )
                for language in ("", *NameLanguage.values)
            },
            "plans": self._same_in_every_language(f"{API}/billing/plans/"),
            "assessments": self._pages(f"{API}/assessments/"),
            "errors": {
                lang: {
                    "not_found": self._get(missing, lang=lang, status=404),
                    "invalid_page": self._get(
                        f"{API}/anatomy/structures/?page=999999", lang=lang, status=404
                    ),
                }
                for lang in LANGUAGES
            },
        }

    # --- Archivos ----------------------------------------------------------------------------

    def _prepare(self, output: Path) -> None:
        """Vacía una exportación anterior; nunca una carpeta con otras cosas."""
        if output.exists():
            if not (output / MARKER).is_file() and any(output.iterdir()):
                raise CommandError(f"{output} no está vacía y no es una exportación anterior.")
            shutil.rmtree(output)
        output.mkdir(parents=True)

    def _write(self, path: Path, payload: Any) -> None:
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(
            json.dumps(payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8"
        )


def iter_exported_files(output: Path) -> Iterator[Path]:
    """Archivos de una exportación (para las pruebas y para quien la publique)."""
    yield from sorted(path for path in output.rglob("*") if path.is_file())
