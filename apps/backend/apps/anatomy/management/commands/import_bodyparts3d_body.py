"""Importa el cuerpo humano completo de BodyParts3D 4.0 (Fase 6, ADR 0037).

Crea y publica las estructuras que aún no existen (las 147 del esqueleto, con su curación, si
no se importaron antes, y las 897 de los demás sistemas), registra el modelo «Cuerpo humano» con
sus tres niveles de detalle y verifica la correspondencia de sus 2229 nodos. Usa el flujo
editorial de cuatro ojos, como el esqueleto (``--editor`` envía; ``--verifier`` verifica,
publica, aprueba el activo y verifica el mapeo). La revisión académica queda pendiente y no
bloquea la integración (ADR 0032).

Datos (en apps/anatomy/data/bodyparts3d/):
- ``body_model.json``: lo genera tools/asset-pipeline (``generate:body``) a partir de
  ``body_nodes.json`` (archivos, sumas y nodos con su concepto, su estructura y su lado).
- ``skeleton_structures.json`` y ``body_structures.json``: la curación, pendiente de revisión.

Es idempotente: lo que ya existe no se modifica.
"""

import json
from pathlib import Path
from typing import Any

from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from apps.accounts.models import User
from apps.assets.choices import AssetStatus, Laterality, MappingStatus
from apps.assets.models import AnatomicalAsset, AssetFile, AssetStructureMapping, ProvenanceRecord
from apps.assets.services import AssetError, approve_asset, set_mapping_status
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
from ...services.sources import bodyparts3d_sources, fma_sources
from .import_bodyparts3d_skeleton import Command as SkeletonCommand

DATA = Path(__file__).resolve().parents[2] / "data" / "bodyparts3d"
MODEL_FILE = DATA / "body_model.json"
SKELETON_CURATION = DATA / "skeleton_structures.json"
BODY_CURATION = DATA / "body_structures.json"

ASSET_TITLE = "Cuerpo humano (BodyParts3D 4.0)"
ASSET_VERSION = "1.0.0"
MAPPING_NOTE = (
    "Correspondencia por el concepto que la propia BodyParts3D 4.0 asigna al archivo del nodo y "
    "la estructura genérica del inventario (curate_bodyparts3d_body, ADR 0037)."
)


def load_data(
    model_file: Path = MODEL_FILE,
    skeleton_file: Path = SKELETON_CURATION,
    body_file: Path = BODY_CURATION,
):
    """Lee el modelo y la curación y comprueba que cubren las mismas estructuras."""
    model = json.loads(model_file.read_text(encoding="utf-8"))
    skeleton = json.loads(skeleton_file.read_text(encoding="utf-8"))["structures"]
    body = json.loads(body_file.read_text(encoding="utf-8"))["structures"]
    curation = {entry["key"]: ("skeleton", entry) for entry in skeleton}
    for entry in body:
        if entry["key"] in curation:
            raise CommandError(f"{entry['key']} está curado dos veces.")
        curation[entry["key"]] = ("body", entry)
    concepts = {node["generic_fma"] for node in model["nodes"]}
    if concepts != set(curation):
        raise CommandError(
            "El modelo y la curación no coinciden: "
            f"sin curar {sorted(concepts - set(curation))}, "
            f"sin nodos {sorted(set(curation) - concepts)}."
        )
    return model, curation


class Command(BaseCommand):
    help = "Importa y publica el cuerpo completo de BodyParts3D 4.0 (estructuras, modelo y mapeo)."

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
                "Correo de un administrador del sistema que aprueba la procedencia PRV-0002 si "
                "aún está en evaluación."
            ),
        )

    def handle(self, *args: Any, **options: Any) -> None:
        model, curation = load_data()
        skeleton = SkeletonCommand()
        editor = skeleton._user(options["editor"], "--editor")
        verifier = skeleton._user(options["verifier"], "--verifier")
        if editor.pk == verifier.pk:
            raise CommandError("El editor y el verificador deben ser personas distintas.")
        for user, flag in ((editor, "--editor"), (verifier, "--verifier")):
            if not is_editor(user):
                raise CommandError(f"{flag}: la cuenta {user.email} no es editora anatómica.")
        approver = (
            skeleton._user(options["approver"], "--approver") if options["approver"] else None
        )

        try:
            with transaction.atomic():
                provenance = skeleton._provenance(model["source"], approver)
                sources = {
                    **bodyparts3d_sources(model["source"], editor),
                    **{f"fma_{key}": value for key, value in fma_sources(editor).items()},
                }
                structures, created = self._structures(curation, sources, editor, verifier)
                asset, mapped = self._asset(model, provenance, structures, editor, verifier)
        except (EditorialError, AssetError) as exc:
            raise CommandError("; ".join(exc.messages)) from exc

        self.stdout.write(
            self.style.SUCCESS(
                f"Cuerpo humano de BodyParts3D 4.0: {created} estructuras nuevas publicadas "
                f"({len(structures) - created} ya existían), {mapped} nodos nuevos verificados "
                f"en «{asset}». Revisión académica: pendiente."
            )
        )

    # --- Estructuras ---------------------------------------------------------------------------

    def _structures(self, curation, sources, editor, verifier):
        systems = set(AnatomicalSystem.objects.values_list("code", flat=True))
        regions = set(AnatomicalRegion.objects.values_list("code", flat=True))
        structures: dict[str, AnatomicalStructure] = {}
        created = 0
        for key, (kind, entry) in sorted(curation.items()):
            unknown = (set(entry["systems"]) - systems) | (set(entry["regions"]) - regions)
            if unknown:
                raise CommandError(f"{key}: catálogos desconocidos {sorted(unknown)}.")
            system, value = SkeletonCommand._external_id(entry)
            existing = StructureExternalId.objects.filter(system=system, value=value).first()
            if existing is not None:
                structures[key] = existing.structure
                continue
            if kind == "skeleton":
                structure = SkeletonCommand._create_structure(entry, system, value, sources, editor)
            else:
                structure = self._create_structure(entry, value, sources, editor)
            structure = apply_transition(structure, EditorialAction.SUBMIT, editor)
            structure = apply_transition(structure, EditorialAction.VERIFY, verifier)
            structures[key] = apply_transition(structure, EditorialAction.PUBLISH, verifier)
            created += 1
        return structures, created

    @staticmethod
    def _create_structure(
        entry: dict[str, Any],
        value: str,
        sources: dict[str, BibliographicSource],
        editor: User,
    ) -> AnatomicalStructure:
        concept = entry["bodyparts3d_concept"]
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
        english_source = (
            sources["fma_database"] if names["en"]["source"] == "FMA" else sources["database"]
        )
        rows = [
            (NameLanguage.ES, NameType.PREFERRED, names["es"]["preferred"], None, ""),
            *(
                (NameLanguage.ES, NameType.SYNONYM, text, None, "")
                for text in names["es"]["synonyms"]
            ),
            (
                NameLanguage.EN,
                NameType.PREFERRED,
                names["en"]["preferred"],
                english_source,
                f"Concepto {entry['fma']}",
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
        StructureExternalId.objects.create(
            structure=structure,
            system=ExternalIdSystem.FMA,
            value=value,
            notes=f"BodyParts3D 4.0: concepto {concept['id']} («{concept['name']}»)",
        )
        AnatomicalCitation.objects.bulk_create(
            [
                AnatomicalCitation(
                    source=sources["database"],
                    structure=structure,
                    scope="Concepto y modelo 3D",
                    locator=f"Release 4.0 · {concept['id']}",
                ),
                AnatomicalCitation(
                    source=sources["article"],
                    structure=structure,
                    scope="Base de datos BodyParts3D",
                ),
                AnatomicalCitation(
                    source=sources["fma_database"],
                    structure=structure,
                    scope="Nombre en inglés y clasificación",
                    locator=f"FMA 5.1.0 · {entry['fma']}",
                ),
            ]
        )
        return structure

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
                    "Cuerpo completo (todos los sistemas de la Release 4.0) generado con "
                    "tools/asset-pipeline (generate:body). Atribución: "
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
                f"«{asset}» tiene archivos distintos de body_model.json: un modelo nuevo debe "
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
                structure=structures[node["generic_fma"]],
                laterality=Laterality(node["laterality"]),
            )
            note = f"BodyParts3D 4.0: {node['name']} ({node['fma']}). {MAPPING_NOTE}"
            set_mapping_status(mapping, verifier, MappingStatus.VERIFIED, note)
            mapped += 1
        return asset, mapped
