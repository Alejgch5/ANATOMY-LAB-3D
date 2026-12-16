"""Importa el cuerpo femenino del Human Reference Atlas (Fase 6, ADR 0039).

Crea y publica las estructuras que el proyecto aún no tiene (útero, ovarios, tubas uterinas,
vagina, ligamentos del útero y del ovario, mama, vasos uterinos, segmentos de la médula, regiones
del cerebro...), registra el modelo «Cuerpo femenino (Human Reference Atlas)» con sus tres
niveles de detalle y verifica la correspondencia de sus nodos, también con las estructuras que ya
existen (hay que importar antes BodyParts3D y Z-Anatomy). Usa el flujo editorial de cuatro ojos
(``--editor`` envía; ``--verifier`` verifica, publica, aprueba el activo y verifica el mapeo); la
procedencia del HRA la aprueba un administrador del sistema (``--approver``). La revisión
académica queda pendiente y no bloquea (ADR 0032).

Datos (en apps/anatomy/data/hra/):
- ``hra_model.json``: lo genera tools/asset-pipeline (``generate:hra``) a partir de
  ``hra_nodes.json`` (archivos, sumas, nodos con su estructura y su lado, y nodos de contexto).
- ``hra_structures.json``: la curación de las estructuras nuevas, pendiente de revisión.

Es idempotente: lo que ya existe no se modifica.
"""

import json
from pathlib import Path
from typing import Any

from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from apps.accounts.models import User
from apps.accounts.roles import RoleCode
from apps.assets.choices import AssetStatus, Laterality, MappingStatus, ProvenanceStatus
from apps.assets.models import AnatomicalAsset, AssetFile, AssetStructureMapping, ProvenanceRecord
from apps.assets.services import AssetError, approve_asset, approve_provenance, set_mapping_status
from apps.core.editorial import EditorialAction
from apps.references.models import BibliographicSource

from ...choices import (
    AnatomicalLayer,
    ExternalIdSystem,
    NameLanguage,
    NameType,
    PrecisionLevel,
    StructureType,
)
from ...hra.source import HRA
from ...models import (
    AnatomicalCitation,
    AnatomicalRegion,
    AnatomicalStructure,
    AnatomicalSystem,
    StructureExternalId,
    StructureName,
    StructureRegion,
    StructureSystem,
)
from ...services.editorial import EditorialError, apply_transition, is_editor
from ...services.sources import fma_sources, hra_sources, z_anatomy_sources
from ...zanatomy.source import Z_ANATOMY
from .import_bodyparts3d_skeleton import Command as SkeletonCommand

DATA = Path(__file__).resolve().parents[2] / "data"
MODEL_FILE = DATA / "hra" / "hra_model.json"
CURATION_FILE = DATA / "hra" / "hra_structures.json"

APPROVAL_NOTE = (
    "Aprobada para uso académico (decisión del responsable del 16-12-2026, ADR 0039): CC BY 4.0, "
    "sin la placenta ni el nódulo linfático de ratón."
)
ASSET_TITLE = "Cuerpo femenino (Human Reference Atlas)"
ASSET_VERSION = "1.0.0"
MAPPING_NOTE = (
    "Correspondencia por el crosswalk del HRA (FMA directamente o Uberon y su referencia cruzada "
    "a FMA 5.1.0), el nombre del nodo y las correcciones documentadas; el lado, por la posición "
    "(curate_hra, ADR 0039)."
)


def load_data(model_file: Path = MODEL_FILE, curation_file: Path = CURATION_FILE):
    """Lee el modelo y la curación; devuelve también las claves que deben existir ya."""
    model = json.loads(model_file.read_text(encoding="utf-8"))
    curation = {
        entry["key"]: entry
        for entry in json.loads(curation_file.read_text(encoding="utf-8"))["structures"]
    }
    keys = {node["key"] for node in model["nodes"]}
    unused = set(curation) - keys
    if unused:
        raise CommandError(f"La curación tiene estructuras sin nodos: {sorted(unused)}.")
    return model, curation, keys - set(curation)


# Longitud del campo «locator» de las citas.
LOCATOR_LENGTH = 120


def node_locator(nodes: list[str]) -> str:
    """«3d-vh-f-united.glb · VH_F_left_ovary (y 1 más)», sin pasar del campo de la cita."""
    text = f"3d-vh-f-united.glb · {nodes[0]}"
    if len(nodes) > 1:
        text += f" (y {len(nodes) - 1} más)"
    return text if len(text) <= LOCATOR_LENGTH else text[: LOCATOR_LENGTH - 1] + "…"


def external_ids(key: str) -> list[tuple[str, str]]:
    """El concepto de FMA o, sin él, el término de Uberon (como identificador «otro»)."""
    if key.startswith("FMA"):
        return [(ExternalIdSystem.FMA, key)]
    return [(ExternalIdSystem.OTHER, key)]


class Command(BaseCommand):
    help = "Importa y publica el cuerpo femenino del Human Reference Atlas (estructuras y modelo)."

    def add_arguments(self, parser) -> None:
        parser.add_argument("--editor", required=True, help="Correo del editor que envía.")
        parser.add_argument(
            "--verifier",
            required=True,
            help="Correo de otro editor, que verifica y publica (principio de cuatro ojos).",
        )
        parser.add_argument(
            "--approver",
            help=(
                "Correo de un administrador del sistema que aprueba la procedencia del HRA si "
                "aún está en evaluación."
            ),
        )

    def handle(self, *args: Any, **options: Any) -> None:
        model, curation, existing = load_data()
        editor = SkeletonCommand._user(options["editor"], "--editor")
        verifier = SkeletonCommand._user(options["verifier"], "--verifier")
        if editor.pk == verifier.pk:
            raise CommandError("El editor y el verificador deben ser personas distintas.")
        for user, flag in ((editor, "--editor"), (verifier, "--verifier")):
            if not is_editor(user):
                raise CommandError(f"{flag}: la cuenta {user.email} no es editora anatómica.")
        approver = (
            SkeletonCommand._user(options["approver"], "--approver")
            if options["approver"]
            else None
        )

        try:
            with transaction.atomic():
                provenance = self._provenance(model["source"], approver)
                sources = {
                    **hra_sources(model["source"], editor),
                    "z_anatomy": z_anatomy_sources(Z_ANATOMY, editor)["database"],
                    **{f"fma_{key}": value for key, value in fma_sources(editor).items()},
                }
                structures, created = self._structures(curation, sources, editor, verifier)
                structures.update(self._existing_structures(existing))
                asset, mapped = self._asset(model, provenance, structures, editor, verifier)
        except (EditorialError, AssetError) as exc:
            raise CommandError("; ".join(exc.messages)) from exc

        self.stdout.write(
            self.style.SUCCESS(
                f"Cuerpo femenino del HRA: {created} estructuras nuevas publicadas "
                f"({len(curation) - created} ya existían), {len(existing)} estructuras de "
                f"BodyParts3D y Z-Anatomy y {mapped} nodos nuevos verificados en «{asset}». "
                "Revisión académica: pendiente."
            )
        )

    # --- Procedencia ----------------------------------------------------------------------------

    @staticmethod
    def _provenance(source: dict[str, Any], approver: User | None) -> ProvenanceRecord:
        record = (
            ProvenanceRecord.objects.filter(source_url=source["landing"]).order_by("code").first()
        )
        if record is None:
            raise CommandError("Falta la ficha de procedencia del Human Reference Atlas.")
        if record.checksum_sha256 != source["files"]["3d-vh-f-united.glb"]["sha256"]:
            raise CommandError(
                f"{record.code} no registra el archivo del HRA usado (suma SHA-256 distinta). "
                "Revisa la ficha de procedencia antes de importar."
            )
        if record.status == ProvenanceStatus.APPROVED:
            return record
        if record.status != ProvenanceStatus.EVALUATING or approver is None:
            raise CommandError(
                f"{record.code} está «{record.get_status_display()}»: un administrador del "
                "sistema debe aprobarla (en la administración o con --approver)."
            )
        if not approver.has_role(RoleCode.SYSTEM_ADMIN):
            raise CommandError("--approver: solo un administrador del sistema aprueba material.")
        return approve_provenance(record, approver, note=APPROVAL_NOTE)

    # --- Estructuras ---------------------------------------------------------------------------

    @staticmethod
    def _find(key: str) -> AnatomicalStructure | None:
        for system, value in external_ids(key):
            found = StructureExternalId.objects.filter(system=system, value=value).first()
            if found is not None:
                return found.structure
        return None

    def _structures(self, curation, sources, editor, verifier):
        systems = set(AnatomicalSystem.objects.values_list("code", flat=True))
        regions = set(AnatomicalRegion.objects.values_list("code", flat=True))
        structures: dict[str, AnatomicalStructure] = {}
        created = 0
        for key, entry in sorted(curation.items()):
            unknown = (set(entry["systems"]) - systems) | (set(entry["regions"]) - regions)
            if unknown:
                raise CommandError(f"{key}: catálogos desconocidos {sorted(unknown)}.")
            structure = self._find(key)
            if structure is not None:
                structures[key] = structure
                continue
            structure = self._create_structure(entry, sources, editor)
            structure = apply_transition(structure, EditorialAction.SUBMIT, editor)
            structure = apply_transition(structure, EditorialAction.VERIFY, verifier)
            structures[key] = apply_transition(structure, EditorialAction.PUBLISH, verifier)
            created += 1
        return structures, created

    @staticmethod
    def _create_structure(
        entry: dict[str, Any], sources: dict[str, BibliographicSource], editor: User
    ) -> AnatomicalStructure:
        structure = AnatomicalStructure.objects.create(
            structure_type=StructureType(entry["type"]),
            layer=AnatomicalLayer(entry["layer"]),
            precision_level=PrecisionLevel.MAIN,
            description_es=entry["description"]["es"],
            description_en=entry["description"]["en"],
            is_fictitious=False,
            created_by=editor,
        )
        names = entry["names"]
        hra = sources["database"]
        from_ta2 = names["es"]["source"] == "Z-Anatomy (TA2)"
        spanish_source = sources["z_anatomy"] if from_ta2 else None
        spanish_locator = "TA2.csv (traducción española)" if from_ta2 else ""
        if entry["fma"]:
            english_source, english_locator = sources["fma_database"], f"Concepto {entry['fma']}"
        else:
            english_source, english_locator = sources["uberon"], f"Término {entry['key']}"
        rows = [
            (
                NameLanguage.ES,
                NameType.PREFERRED,
                names["es"]["preferred"],
                spanish_source,
                spanish_locator,
            ),
            *(
                (NameLanguage.ES, NameType.SYNONYM, text, None, "")
                for text in names["es"]["synonyms"]
            ),
            (
                NameLanguage.EN,
                NameType.PREFERRED,
                names["en"]["preferred"],
                english_source,
                english_locator,
            ),
        ]
        StructureName.objects.bulk_create(
            StructureName(
                structure=structure,
                language=language,
                name_type=name_type,
                text=text,
                source=source,
                source_locator=locator,
            )
            for language, name_type, text, source, locator in rows
        )
        StructureSystem.objects.bulk_create(
            StructureSystem(structure=structure, system_id=code, is_primary=order == 0)
            for order, code in enumerate(entry["systems"])
        )
        StructureRegion.objects.bulk_create(
            StructureRegion(structure=structure, region_id=code, is_primary=order == 0)
            for order, code in enumerate(entry["regions"])
        )
        for system, value in external_ids(entry["key"]):
            if not StructureExternalId.objects.filter(system=system, value=value).exists():
                StructureExternalId.objects.create(
                    structure=structure,
                    system=system,
                    value=value,
                    notes=f"Human Reference Atlas: «{names['en']['preferred']}» (ADR 0039)",
                )
        citations = [
            AnatomicalCitation(
                source=hra,
                structure=structure,
                scope="Modelo 3D",
                locator=node_locator(entry["hra_nodes"]),
            )
        ]
        if entry["fma"]:
            citations.append(
                AnatomicalCitation(
                    source=sources["fma_database"],
                    structure=structure,
                    scope="Concepto y clasificación",
                    locator=f"FMA 5.1.0 · {entry['fma']}",
                )
            )
        else:
            citations.append(
                AnatomicalCitation(
                    source=sources["uberon"],
                    structure=structure,
                    scope="Concepto y nombre inglés",
                    locator=f"Uberon {HRA['uberon']['version']} · {entry['key']}",
                )
            )
        AnatomicalCitation.objects.bulk_create(citations)
        return structure

    @classmethod
    def _existing_structures(cls, keys: set[str]) -> dict[str, AnatomicalStructure]:
        """Estructuras de BodyParts3D, Z-Anatomy o FMA que también tienen nodos en el HRA."""
        found: dict[str, AnatomicalStructure] = {}
        missing = []
        for key in sorted(keys):
            structure = cls._find(key)
            if structure is None:
                missing.append(key)
            else:
                found[key] = structure
        if missing:
            raise CommandError(
                "Faltan estructuras que el HRA reutiliza (importa antes BodyParts3D y Z-Anatomy): "
                f"{', '.join(missing[:10])}{'…' if len(missing) > 10 else ''}."
            )
        return found

    # --- Modelo 3D y mapeo ----------------------------------------------------------------------

    @staticmethod
    def _asset(model, provenance: ProvenanceRecord, structures, editor, verifier):
        asset = AnatomicalAsset.objects.filter(title=ASSET_TITLE, version=ASSET_VERSION).first()
        if asset is None:
            asset = AnatomicalAsset.objects.create(
                title=ASSET_TITLE,
                version=ASSET_VERSION,
                provenance=provenance,
                proposed_by=editor,
                notes=(
                    "Cuerpo femenino del Human Reference Atlas (aparato reproductor femenino, "
                    "mama, vísceras, encéfalo, médula espinal, ojos, rodillas, columna y pelvis) "
                    "generado con tools/asset-pipeline (generate:hra). Licencia CC BY 4.0. "
                    f"Atribución: {model['source']['attribution']}. Mallas sin identidad que se "
                    f"conservan como contexto (se ven, no se seleccionan): {len(model['context'])}."
                ),
            )
            for item in model["files"]:
                AssetFile.objects.create(
                    asset=asset,
                    lod=item["lod"],
                    storage_key=item["storage_key"],
                    size_bytes=item["size_bytes"],
                    checksum_sha256=item["checksum_sha256"],
                    compression=item["compression"],
                )
        stored = {(file.storage_key, file.checksum_sha256) for file in asset.files.all()}
        expected = {(item["storage_key"], item["checksum_sha256"]) for item in model["files"]}
        if stored != expected:
            raise CommandError(
                f"«{asset}» tiene archivos distintos de hra_model.json: un modelo nuevo debe "
                "registrarse como una versión nueva del activo."
            )
        if asset.status == AssetStatus.PROPOSED:
            asset = approve_asset(asset, verifier)
        elif asset.status == AssetStatus.RETIRED:
            raise CommandError(f"«{asset}» está retirado.")

        mapped_nodes = set(asset.mappings.values_list("node_name", flat=True))
        mapped = 0
        for node in model["nodes"]:
            if node["node"] in mapped_nodes:
                continue
            mapping = AssetStructureMapping.objects.create(
                asset=asset,
                node_name=node["node"],
                structure=structures[node["key"]],
                laterality=Laterality(node["laterality"]),
            )
            concept = node["fma"] or node["key"]
            crosswalk = f"crosswalk {node['crosswalk']}" if node["crosswalk"] else "sin crosswalk"
            note = f"HRA: {node['node']} ({concept}; {crosswalk}; {node['method']}). {MAPPING_NOTE}"
            set_mapping_status(mapping, verifier, MappingStatus.VERIFIED, note)
            mapped += 1
        return asset, mapped
