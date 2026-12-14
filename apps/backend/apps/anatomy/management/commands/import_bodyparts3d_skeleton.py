"""Importa el esqueleto real de BodyParts3D 4.0 (Fase 6, ADR 0033).

Crea y publica las 147 estructuras del esqueleto, registra el modelo 3D con sus tres niveles de
detalle y verifica la correspondencia de sus 242 nodos. No hay un camino de publicación nuevo:
usa el flujo editorial de cuatro ojos (``--editor`` envía; ``--verifier`` verifica, publica,
aprueba el activo y verifica el mapeo). La revisión académica queda pendiente y se muestra así
(ADR 0032): no bloquea la integración.

Datos (en apps/anatomy/data/bodyparts3d/):
- ``skeleton_model.json``: lo genera tools/asset-pipeline desde la Release 4.0 (archivos, sumas
  SHA-256 y nodos con su concepto FMA y lateralidad).
- ``skeleton_structures.json``: curación del proyecto preparada con ayuda de IA (nombres en
  español, forma, regiones, sistemas y descripciones), pendiente de revisión académica.

No crea relaciones: las articulaciones esperan una fuente verificable que permita el trabajo
asistido por IA (decisión pendiente del responsable del proyecto).

Es idempotente: lo que ya existe (estructura con el mismo identificador externo, activo con el
mismo título y versión, nodo ya mapeado) no se modifica.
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
from apps.references.models import BibliographicSource, SourceType

from ...choices import (
    AnatomicalLayer,
    BoneShape,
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
    BoneDetail,
    StructureExternalId,
    StructureName,
    StructureRegion,
    StructureSystem,
)
from ...services.editorial import EditorialError, apply_transition, is_editor

DATA = Path(__file__).resolve().parents[2] / "data" / "bodyparts3d"
MODEL_FILE = DATA / "skeleton_model.json"
CURATION_FILE = DATA / "skeleton_structures.json"

PROVENANCE_CODE = "PRV-0002"
ASSET_TITLE = "Esqueleto humano (BodyParts3D 4.0)"
ASSET_VERSION = "1.0.0"
DATABASE_URL = "https://dbarchive.biosciencedbc.jp/en/bodyparts3d/download.html"
ARTICLE_PMID = "18835852"
APPROVAL_NOTE = (
    "Decisión del responsable del proyecto del 13-12-2026: usar BodyParts3D (CC BY 4.0) con "
    "atribución. Licencia, versión y atribución verificadas en la fuente oficial el 13-12-2026."
)
MAPPING_NOTE = (
    "Correspondencia por el concepto FMA que la propia BodyParts3D 4.0 asigna al archivo del "
    "nodo (import_bodyparts3d_skeleton)."
)


def load_data(model_file: Path = MODEL_FILE, curation_file: Path = CURATION_FILE):
    """Lee los dos archivos y comprueba que describen las mismas estructuras."""
    model = json.loads(model_file.read_text(encoding="utf-8"))
    curation = json.loads(curation_file.read_text(encoding="utf-8"))["structures"]
    keys = {entry["key"] for entry in curation}
    if len(keys) != len(curation):
        raise CommandError("skeleton_structures.json repite alguna estructura.")
    concepts = {node["generic_fma"] for node in model["nodes"]}
    if concepts != keys:
        raise CommandError(
            "El modelo y la curación no coinciden: "
            f"sin curar {sorted(concepts - keys)}, sin nodos {sorted(keys - concepts)}."
        )
    return model, curation


class Command(BaseCommand):
    help = "Importa y publica el esqueleto real de BodyParts3D 4.0 (estructuras, modelo y mapeo)."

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
        editor = self._user(options["editor"], "--editor")
        verifier = self._user(options["verifier"], "--verifier")
        if editor.pk == verifier.pk:
            raise CommandError("El editor y el verificador deben ser personas distintas.")
        for user, flag in ((editor, "--editor"), (verifier, "--verifier")):
            if not is_editor(user):
                raise CommandError(f"{flag}: la cuenta {user.email} no es editora anatómica.")
        approver = self._user(options["approver"], "--approver") if options["approver"] else None

        try:
            with transaction.atomic():
                provenance = self._provenance(model["source"], approver)
                sources = self._sources(model["source"], editor)
                structures, created = self._structures(curation, sources, editor, verifier)
                asset, mapped = self._asset(model, provenance, structures, editor, verifier)
        except (EditorialError, AssetError) as exc:
            raise CommandError("; ".join(exc.messages)) from exc

        self.stdout.write(
            self.style.SUCCESS(
                f"Esqueleto de BodyParts3D 4.0: {created} estructuras nuevas publicadas "
                f"({len(structures) - created} ya existían), {mapped} nodos nuevos verificados "
                f"en «{asset}». Revisión académica: pendiente."
            )
        )

    # --- Cuentas y procedencia ------------------------------------------------------------------

    @staticmethod
    def _user(email: str, flag: str) -> User:
        user = User.objects.filter(email__iexact=email, is_active=True).first()
        if user is None:
            raise CommandError(f"{flag}: no hay ninguna cuenta activa con el correo {email}.")
        return user

    def _provenance(self, source: dict[str, Any], approver: User | None) -> ProvenanceRecord:
        record = ProvenanceRecord.objects.filter(code=PROVENANCE_CODE).first()
        if record is None:
            raise CommandError(f"Falta el registro de procedencia {PROVENANCE_CODE}.")
        expected = source["files"]["isa_BP3D_4.0_obj_99.zip"]["sha256"]
        if record.checksum_sha256 != expected:
            raise CommandError(
                f"{PROVENANCE_CODE} no registra la Release 4.0 usada (suma SHA-256 distinta). "
                "Revisa la ficha de procedencia antes de importar."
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

    # --- Fuentes bibliográficas -----------------------------------------------------------------

    @staticmethod
    def _sources(source: dict[str, Any], editor: User) -> dict[str, BibliographicSource]:
        database = BibliographicSource.objects.filter(
            url=DATABASE_URL, is_fictitious=False
        ).first() or BibliographicSource.objects.create(
            source_type=SourceType.DATABASE,
            title="BodyParts3D",
            authors="The Database Center for Life Science (DBCLS)",
            edition=f"Release {source['release']}",
            year=int(source["released_on"][:4]),
            publisher=source["holder"],
            url=DATABASE_URL,
            accessed_at=source["retrieved_on"],
            language="en",
            notes=f"Licencia {source['license']}. Atribución: {source['attribution']}",
            created_by=editor,
        )
        article = BibliographicSource.objects.filter(
            pmid=ARTICLE_PMID
        ).first() or BibliographicSource.objects.create(
            source_type=SourceType.JOURNAL_ARTICLE,
            title="BodyParts3D: 3D structure database for anatomical concepts",
            authors="Mitsuhashi N, Fujieda K, Tamura T, Kawamoto S, Takagi T, Okubo K",
            journal="Nucleic Acids Research",
            year=2008,
            pmid=ARTICLE_PMID,
            language="en",
            notes=(
                "Cita de la página oficial de BodyParts3D (README_e.html): «Nucleic Acids Res. "
                "2008 Oct 3. PMID: 18835852»."
            ),
            created_by=editor,
        )
        return {"database": database, "article": article}

    # --- Estructuras ---------------------------------------------------------------------------

    def _structures(
        self,
        curation: list[dict[str, Any]],
        sources: dict[str, BibliographicSource],
        editor: User,
        verifier: User,
    ) -> tuple[dict[str, AnatomicalStructure], int]:
        systems = set(AnatomicalSystem.objects.values_list("code", flat=True))
        regions = set(AnatomicalRegion.objects.values_list("code", flat=True))
        structures, created = {}, 0
        for entry in curation:
            unknown = (set(entry["systems"]) - systems) | (set(entry["regions"]) - regions)
            if unknown:
                raise CommandError(f"{entry['key']}: catálogos desconocidos {sorted(unknown)}.")
            system, value = self._external_id(entry)
            existing = StructureExternalId.objects.filter(system=system, value=value).first()
            if existing is not None:
                structures[entry["key"]] = existing.structure
                continue
            structure = self._create_structure(entry, system, value, sources, editor)
            structure = apply_transition(structure, EditorialAction.SUBMIT, editor)
            structure = apply_transition(structure, EditorialAction.VERIFY, verifier)
            structures[entry["key"]] = apply_transition(
                structure, EditorialAction.PUBLISH, verifier
            )
            created += 1
        return structures, created

    @staticmethod
    def _external_id(entry: dict[str, Any]) -> tuple[str, str]:
        if entry["fma"]:
            return ExternalIdSystem.FMA, entry["fma"]
        # Sin concepto FMA propio (p. ej., el disco T12-L1, que BodyParts3D asigna al concepto
        # genérico): se identifica por el concepto de BodyParts3D.
        return ExternalIdSystem.OTHER, f"BodyParts3D {entry['bodyparts3d_concept']['id']}"

    @staticmethod
    def _create_structure(
        entry: dict[str, Any],
        system: str,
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
        rows = [
            (NameLanguage.ES, NameType.PREFERRED, names["es"]["preferred"], None),
            *((NameLanguage.ES, NameType.SYNONYM, text, None) for text in names["es"]["synonyms"]),
            *(
                (NameLanguage.ES, NameType.ABBREVIATION, text, None)
                for text in names["es"]["abbreviations"]
            ),
            *((NameLanguage.ES, NameType.OBSOLETE, text, None) for text in names["es"]["obsolete"]),
            (
                NameLanguage.EN,
                NameType.PREFERRED,
                names["en"]["preferred"],
                sources["database"] if names["en"]["from_source"] else None,
            ),
            *((NameLanguage.EN, NameType.SYNONYM, text, None) for text in names["en"]["synonyms"]),
            *(
                (NameLanguage.EN, NameType.ABBREVIATION, text, None)
                for text in names["en"]["abbreviations"]
            ),
        ]
        StructureName.objects.bulk_create(
            StructureName(
                structure=structure,
                language=language,
                name_type=name_type,
                text=text,
                source=source,
                source_locator=f"Concepto {concept['id']} («{concept['name']}»)" if source else "",
            )
            for language, name_type, text, source in rows
        )
        StructureSystem.objects.bulk_create(
            StructureSystem(structure=structure, system_id=code, is_primary=order == 0)
            for order, code in enumerate(entry["systems"])
        )
        StructureRegion.objects.bulk_create(
            StructureRegion(structure=structure, region_id=code, is_primary=order == 0)
            for order, code in enumerate(entry["regions"])
        )
        if entry["type"] == StructureType.BONE:
            shape = BoneShape(entry["bone_shape"])
            BoneDetail.objects.create(structure=structure, bone_shape=shape)
        StructureExternalId.objects.create(
            structure=structure,
            system=system,
            value=value,
            notes=f"BodyParts3D 4.0: concepto {concept['id']} («{concept['name']}»)",
        )
        AnatomicalCitation.objects.create(
            source=sources["database"],
            structure=structure,
            scope="Nombre en inglés, concepto FMA y modelo 3D",
            locator=f"Release 4.0 · {concept['id']}",
        )
        AnatomicalCitation.objects.create(
            source=sources["article"], structure=structure, scope="Base de datos BodyParts3D"
        )
        return structure

    # --- Modelo 3D y mapeo ----------------------------------------------------------------------

    def _asset(
        self,
        model: dict[str, Any],
        provenance: ProvenanceRecord,
        structures: dict[str, AnatomicalStructure],
        editor: User,
        verifier: User,
    ) -> tuple[AnatomicalAsset, int]:
        asset = AnatomicalAsset.objects.filter(title=ASSET_TITLE, version=ASSET_VERSION).first()
        if asset is None:
            asset = AnatomicalAsset.objects.create(
                title=ASSET_TITLE,
                version=ASSET_VERSION,
                provenance=provenance,
                proposed_by=editor,
                notes=(
                    "Esqueleto completo (huesos, cartílagos costales y discos intervertebrales) "
                    "generado con tools/asset-pipeline desde la Release 4.0. "
                    f"Atribución: {model['source']['attribution']}"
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
                f"«{asset}» tiene archivos distintos de skeleton_model.json: un modelo nuevo "
                "debe registrarse como una versión nueva del activo."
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
