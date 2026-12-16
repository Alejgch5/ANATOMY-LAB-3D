"""Importa el cuerpo humano de Z-Anatomy (Fase 6, ADR 0038).

Crea y publica las estructuras que BodyParts3D 4.0 no tiene (nervios periféricos, músculos,
vasos, ligamentos, nódulos linfáticos...), registra el modelo «Cuerpo humano (Z-Anatomy)» con sus
tres niveles de detalle y verifica la correspondencia de sus nodos, también con las estructuras
de BodyParts3D que ya existen (hay que importar antes el cuerpo de BodyParts3D). Usa el flujo
editorial de cuatro ojos (``--editor`` envía; ``--verifier`` verifica, publica, aprueba el activo
y verifica el mapeo); la procedencia PRV-0001 la aprueba un administrador del sistema
(``--approver``). La revisión académica queda pendiente y no bloquea (ADR 0032).

Los nervios que antes no tenían modelo 3D (los de FMA que publica ``import_fma_relations``) y
ahora lo tienen en Z-Anatomy se revisan: su descripción deja de decir que no tienen modelo 3D.

Datos (en apps/anatomy/data/z_anatomy/):
- ``z_anatomy_model.json``: lo genera tools/asset-pipeline (``generate:zanatomy``) a partir de
  ``z_anatomy_nodes.json`` (archivos, sumas y nodos con su estructura y su lado).
- ``z_anatomy_structures.json``: la curación de las estructuras nuevas, pendiente de revisión.

Es idempotente: lo que ya existe no se modifica (salvo esa revisión de los nervios).
"""

import hashlib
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
from ...services.sources import fma_sources, z_anatomy_sources
from .import_bodyparts3d_skeleton import Command as SkeletonCommand

DATA = Path(__file__).resolve().parents[2] / "data"
MODEL_FILE = DATA / "z_anatomy" / "z_anatomy_model.json"
CURATION_FILE = DATA / "z_anatomy" / "z_anatomy_structures.json"
BODYPARTS3D_FILES = (
    DATA / "bodyparts3d" / "skeleton_structures.json",
    DATA / "bodyparts3d" / "body_structures.json",
)

PROVENANCE_CODE = "PRV-0001"
APPROVAL_NOTE = (
    "Aprobada para uso académico (decisión del responsable del 15-12-2026, ADR 0038): revisión "
    "anterior a 2027, CC BY-SA 4.0 según Z-LICENSE, sin los componentes excluidos."
)
ASSET_TITLE = "Cuerpo humano (Z-Anatomy)"
ASSET_VERSION = "1.0.0"
MAPPING_NOTE = (
    "Correspondencia por el nombre del objeto de Z-Anatomy con el concepto de FMA 5.1.0 (o con el "
    "propio nombre del objeto) y su lado por el sufijo del objeto (curate_z_anatomy, ADR 0038)."
)
# Frase de los nervios sin modelo 3D (import_fma_relations): si la tienen, se revisan.
NO_MODEL = "no tiene modelo 3D"


def load_data(
    model_file: Path = MODEL_FILE,
    curation_file: Path = CURATION_FILE,
    bodyparts3d_files: tuple[Path, ...] = BODYPARTS3D_FILES,
):
    """Lee el modelo y la curación y comprueba que cubren las mismas estructuras."""
    model = json.loads(model_file.read_text(encoding="utf-8"))
    curation = {
        entry["key"]: entry
        for entry in json.loads(curation_file.read_text(encoding="utf-8"))["structures"]
    }
    bodyparts3d = {
        entry["key"]
        for path in bodyparts3d_files
        for entry in json.loads(path.read_text(encoding="utf-8"))["structures"]
    }
    keys = {node["key"] for node in model["nodes"]}
    uncurated = keys - set(curation) - bodyparts3d
    unused = set(curation) - keys
    if uncurated or unused:
        raise CommandError(
            "El modelo y la curación no coinciden: "
            f"sin curar {sorted(uncurated)}, sin nodos {sorted(unused)}."
        )
    return model, curation, keys & bodyparts3d


def _external_ids(entry: dict[str, Any]) -> list[tuple[str, str]]:
    """El concepto de FMA o, si no lo hay, un identificador estable del objeto de Z-Anatomy (no
    se guardan los códigos de TA2, cuya reutilización está por confirmar)."""
    if entry["fma"]:
        return [(ExternalIdSystem.FMA, entry["fma"])]
    digest = hashlib.sha256(entry["key"].encode("utf-8")).hexdigest()[:16]
    return [(ExternalIdSystem.OTHER, f"Z-Anatomy {digest}")]


class Command(BaseCommand):
    help = "Importa y publica el cuerpo de Z-Anatomy (estructuras, modelo y mapeo)."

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
                "Correo de un administrador del sistema que aprueba la procedencia PRV-0001 si "
                "aún está en evaluación."
            ),
        )

    def handle(self, *args: Any, **options: Any) -> None:
        model, curation, bodyparts3d = load_data()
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
                    **z_anatomy_sources(model["source"], editor),
                    **{f"fma_{key}": value for key, value in fma_sources(editor).items()},
                }
                structures, created, revised = self._structures(curation, sources, editor, verifier)
                structures.update(self._bodyparts3d(bodyparts3d))
                asset, mapped = self._asset(model, provenance, structures, editor, verifier)
        except (EditorialError, AssetError) as exc:
            raise CommandError("; ".join(exc.messages)) from exc

        self.stdout.write(
            self.style.SUCCESS(
                f"Cuerpo humano de Z-Anatomy: {created} estructuras nuevas publicadas "
                f"({len(curation) - created} ya existían; {revised} nervios con modelo 3D "
                f"revisados), {mapped} nodos nuevos verificados en «{asset}». "
                "Revisión académica: pendiente."
            )
        )

    # --- Procedencia ----------------------------------------------------------------------------

    @staticmethod
    def _provenance(source: dict[str, Any], approver: User | None) -> ProvenanceRecord:
        record = ProvenanceRecord.objects.filter(code=PROVENANCE_CODE).first()
        if record is None:
            raise CommandError(f"Falta el registro de procedencia {PROVENANCE_CODE}.")
        expected = source["files"]["Z-Anatomy.zip"]["sha256"]
        if record.checksum_sha256 != expected:
            raise CommandError(
                f"{PROVENANCE_CODE} no registra la revisión de Z-Anatomy usada (suma SHA-256 "
                "distinta). Revisa la ficha de procedencia antes de importar."
            )
        if record.status == ProvenanceStatus.APPROVED:
            return record
        if record.status != ProvenanceStatus.EVALUATING or approver is None:
            raise CommandError(
                f"{PROVENANCE_CODE} está «{record.get_status_display()}»: un administrador del "
                "sistema debe aprobarla (en la administración o con --approver)."
            )
        if not approver.has_role(RoleCode.SYSTEM_ADMIN):
            raise CommandError("--approver: solo un administrador del sistema aprueba material.")
        return approve_provenance(record, approver, note=APPROVAL_NOTE)

    # --- Estructuras ---------------------------------------------------------------------------

    @staticmethod
    def _existing(entry: dict[str, Any]) -> AnatomicalStructure | None:
        for system, value in _external_ids(entry):
            found = StructureExternalId.objects.filter(system=system, value=value).first()
            if found is not None:
                return found.structure
        return None

    def _structures(self, curation, sources, editor, verifier):
        systems = set(AnatomicalSystem.objects.values_list("code", flat=True))
        regions = set(AnatomicalRegion.objects.values_list("code", flat=True))
        structures: dict[str, AnatomicalStructure] = {}
        created = revised = 0
        for key, entry in sorted(curation.items()):
            unknown = (set(entry["systems"]) - systems) | (set(entry["regions"]) - regions)
            if unknown:
                raise CommandError(f"{key}: catálogos desconocidos {sorted(unknown)}.")
            structure = self._existing(entry)
            if structure is not None:
                if NO_MODEL in structure.description_es:
                    structure = self._give_model(structure, entry, editor, verifier)
                    revised += 1
                structures[key] = structure
                continue
            structure = self._create_structure(entry, sources, editor)
            structure = apply_transition(structure, EditorialAction.SUBMIT, editor)
            structure = apply_transition(structure, EditorialAction.VERIFY, verifier)
            structures[key] = apply_transition(structure, EditorialAction.PUBLISH, verifier)
            created += 1
        return structures, created, revised

    @staticmethod
    def _give_model(structure, entry, editor, verifier) -> AnatomicalStructure:
        """Revisión de un nervio que ahora tiene modelo 3D en Z-Anatomy: queda con la descripción
        y las regiones de la curación, como si lo hubiera creado esta importación."""
        note = "Ahora tiene modelo 3D en «Cuerpo humano (Z-Anatomy)» (ADR 0038)."
        structure = apply_transition(structure, EditorialAction.REVISE, editor, note=note)
        structure.description_es = entry["description"]["es"]
        structure.description_en = entry["description"]["en"]
        structure.save(update_fields=["description_es", "description_en"])
        if not structure.region_links.exists():
            StructureRegion.objects.bulk_create(
                StructureRegion(structure=structure, region_id=code, is_primary=order == 0)
                for order, code in enumerate(entry["regions"])
            )
        structure = apply_transition(structure, EditorialAction.SUBMIT, editor, note=note)
        structure = apply_transition(structure, EditorialAction.VERIFY, verifier)
        return apply_transition(structure, EditorialAction.PUBLISH, verifier, note=note)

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
        zanatomy = sources["database"]
        spanish_source = zanatomy if names["es"]["source"] == "Z-Anatomy (TA2)" else None
        spanish_locator = "TA2.csv (traducción española)" if spanish_source else ""
        english_source = sources["fma_database"] if names["en"]["source"] == "FMA" else zanatomy
        english_locator = f"Concepto {entry['fma']}" if entry["fma"] else "Nombre del objeto"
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
            *(
                (NameLanguage.EN, NameType.SYNONYM, text, zanatomy, "Nombre del objeto")
                for text in names["en"]["synonyms"]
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
        for system, value in _external_ids(entry):
            if not StructureExternalId.objects.filter(system=system, value=value).exists():
                StructureExternalId.objects.create(
                    structure=structure,
                    system=system,
                    value=value,
                    notes=f"Z-Anatomy: «{names['en']['preferred']}» (ADR 0038)",
                )
        citations = [
            AnatomicalCitation(
                source=zanatomy,
                structure=structure,
                scope="Modelo 3D y nombres",
                locator="Startup.blend",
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
        AnatomicalCitation.objects.bulk_create(citations)
        return structure

    @staticmethod
    def _bodyparts3d(keys: set[str]) -> dict[str, AnatomicalStructure]:
        """Estructuras de BodyParts3D 4.0 que también tienen nodos en Z-Anatomy."""
        found = {
            external.value: external.structure
            for external in StructureExternalId.objects.filter(
                system=ExternalIdSystem.FMA, value__in=keys
            ).select_related("structure")
        }
        missing = sorted(keys - set(found))
        if missing:
            raise CommandError(
                "Faltan estructuras de BodyParts3D 4.0 (importa antes el esqueleto y el cuerpo): "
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
                    "Cuerpo de Z-Anatomy (nervios periféricos, músculos, vasos y demás anatomía "
                    "que BodyParts3D 4.0 no tiene) generado con tools/asset-pipeline "
                    "(generate:zanatomy). Licencia CC BY-SA 4.0. Atribución: "
                    f"{model['source']['attribution']}"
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
                f"«{asset}» tiene archivos distintos de z_anatomy_model.json: un modelo nuevo debe "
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
            concept = node["fma"] or "sin concepto de FMA"
            note = f"Z-Anatomy: {node['node']} ({concept}). {MAPPING_NOTE}"
            set_mapping_status(mapping, verifier, MappingStatus.VERIFIED, note)
            mapped += 1
        return asset, mapped
