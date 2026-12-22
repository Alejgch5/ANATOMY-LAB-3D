"""Importa y publica las relaciones de FMA 5.1.0 entre estructuras ya publicadas (ADR 0036).

Lee ``apps/anatomy/data/fma/fma_relations.json`` (lo genera ``extract_fma_relations``) y crea
cada relación por el flujo editorial de cuatro ojos: ``--editor`` envía; ``--verifier``
verifica y publica. Cada relación cita la base de datos FMA (con las aserciones que la
respaldan) y el artículo de referencia del modelo. La revisión académica queda pendiente y no
bloquea la integración (ADR 0032).

Antes, la ficha de procedencia de FMA (PRV-0005 en una base de datos nueva; se busca por su
fuente) debe estar aprobada por un administrador del sistema (en la administración o con
``--approver``) y registrar el mismo archivo de FMA (suma SHA-256).

Primero crea y publica los nervios con nombre que la inervación necesita y que BodyParts3D no
modela («fma_structures»; nombres en español en ``fma_structures_es.json``): son estructuras sin
modelo 3D. Después, las relaciones cuyos dos extremos existen como estructuras del proyecto
(identificador externo FMA); las demás se cuentan y se omiten. Una relación que la regla del
proyecto rechace al validarla se omite y se informa. Es idempotente: lo que ya existe no se
vuelve a crear.
"""

import json
from pathlib import Path
from typing import Any

from django.core.exceptions import ValidationError
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from apps.accounts.models import User
from apps.accounts.roles import RoleCode
from apps.assets.choices import ProvenanceStatus
from apps.assets.models import ProvenanceRecord
from apps.assets.services import AssetError, approve_provenance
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
from ...fma.release import FMA_RELEASE
from ...models import (
    AnatomicalCitation,
    AnatomicalStructure,
    StructureExternalId,
    StructureName,
    StructureRelationship,
    StructureSystem,
)
from ...rules import SYMMETRIC_RELATIONSHIP_TYPES
from ...services.editorial import EditorialError, apply_transition, is_editor
from ...services.sources import fma_sources
from .extract_fma_relations import RELATIONS_FILE

LOCATOR_MAX = 120
NAMES_FILE = RELATIONS_FILE.with_name("fma_structures_es.json")
NERVE_NOUNS = {
    "NERVE": ("Nervio", "nerve"),
    "PLEXUS": ("Plexo nervioso", "nerve plexus"),
    "GANGLION": ("Ganglio", "ganglion"),
}
APPROVAL_NOTE = (
    "Decisión del responsable del proyecto del 15-12-2026: usar FMA como fuente de las "
    "relaciones. Licencia (CC BY 4.0), versión (5.1.0) y archivo verificados en el servidor "
    "oficial el 15-12-2026."
)


def load_relations(path: Path = RELATIONS_FILE) -> dict[str, Any]:
    """Lee el archivo y comprueba que procede de la versión verificada de FMA."""
    document = json.loads(path.read_text(encoding="utf-8"))
    source = document["source"]
    if source["sha256"] != FMA_RELEASE["sha256"] or source["version"] != FMA_RELEASE["version"]:
        raise CommandError(
            f"{path.name} no procede de FMA {FMA_RELEASE['version']} verificada: vuelve a "
            "generarlo con extract_fma_relations."
        )
    return document


def evidence_lines(evidence: list[dict[str, Any]]) -> str:
    lines = []
    for item in evidence:
        line = (
            f"{item['subject']} «{item['subject_label']}» {item['property']} "
            f"{item['object']} «{item['object_label']}»"
        )
        if item.get("via"):
            chain = " → ".join(f"{step['fma']} «{step['label']}»" for step in item["via"])
            line += f" (por {chain})"
        lines.append(line)
    return "\n".join(lines)


def nerve_description(type_code: str, paired: bool) -> dict[str, str]:
    """Plantilla de los nervios sin modelo 3D (solo lo que dicen los datos)."""
    noun_es, noun_en = NERVE_NOUNS[type_code]
    pair_es, pair_en = (" par", "Paired ") if paired else ("", "")
    return {
        "es": (
            f"{noun_es}{pair_es} del sistema nervioso periférico. BodyParts3D 4.0 no lo modela: "
            "no tiene modelo 3D."
        ),
        "en": (
            f"{(pair_en + noun_en).capitalize()} of the peripheral nervous system. BodyParts3D "
            "4.0 does not model it: it has no 3D model."
        ),
    }


class Command(BaseCommand):
    help = "Importa y publica las relaciones de FMA 5.1.0 entre las estructuras del proyecto."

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
                "Correo de un administrador del sistema que aprueba la procedencia de FMA "
                "(PRV-0005) si aún está en evaluación."
            ),
        )

    def handle(self, *args: Any, **options: Any) -> None:
        document = load_relations()
        editor = self._user(options["editor"], "--editor")
        verifier = self._user(options["verifier"], "--verifier")
        if editor.pk == verifier.pk:
            raise CommandError("El editor y el verificador deben ser personas distintas.")
        for user, flag in ((editor, "--editor"), (verifier, "--verifier")):
            if not is_editor(user):
                raise CommandError(f"{flag}: la cuenta {user.email} no es editora anatómica.")
        approver = self._user(options["approver"], "--approver") if options["approver"] else None

        structures = {
            link.value: link.structure
            for link in StructureExternalId.objects.filter(
                system=ExternalIdSystem.FMA, structure__is_fictitious=False
            ).select_related("structure")
        }
        names = json.loads(NAMES_FILE.read_text(encoding="utf-8"))["names"]
        missing_names = sorted(
            entry["fma"] for entry in document["fma_structures"] if entry["fma"] not in names
        )
        if missing_names:
            raise CommandError(f"Faltan nombres en español: {', '.join(missing_names)}.")
        created = existing = missing = 0
        rejected: list[str] = []
        new_structures = 0
        try:
            with transaction.atomic():
                self._provenance(approver)
                sources = fma_sources(editor)
                for entry in document["fma_structures"]:
                    if entry["fma"] in structures:
                        continue
                    structures[entry["fma"]] = self._create_nerve(
                        entry, names[entry["fma"]], sources, editor, verifier
                    )
                    new_structures += 1
                for entry in document["relationships"]:
                    source = structures.get(entry["source"])
                    target = structures.get(entry["target"])
                    if source is None or target is None:
                        missing += 1
                        continue
                    if self._exists(entry["type"], source, target):
                        existing += 1
                        continue
                    try:
                        with transaction.atomic():
                            self._create(entry, source, target, sources, editor, verifier)
                    except ValidationError as exc:
                        rejected.append(
                            f"{entry['type']} {entry['source']} → {entry['target']}: {exc}"
                        )
                        continue
                    created += 1
        except (EditorialError, AssetError) as exc:
            raise CommandError("; ".join(exc.messages)) from exc

        for line in rejected:
            self.stderr.write(f"Rechazada por la regla del proyecto: {line}")
        self.stdout.write(
            self.style.SUCCESS(
                f"FMA {FMA_RELEASE['version']}: {new_structures} nervios sin modelo 3D nuevos; "
                f"{created} relaciones nuevas publicadas ({existing} ya existían; {missing} "
                f"omitidas porque falta alguna estructura; {len(rejected)} rechazadas por la "
                "regla del proyecto). Revisión académica: pendiente."
            )
        )

    @staticmethod
    def _user(email: str, flag: str) -> User:
        user = User.objects.filter(email__iexact=email, is_active=True).first()
        if user is None:
            raise CommandError(f"{flag}: no hay ninguna cuenta activa con el correo {email}.")
        return user

    @staticmethod
    def _provenance(approver: User | None) -> ProvenanceRecord:
        record = (
            ProvenanceRecord.objects.filter(source_url=FMA_RELEASE["url"]).order_by("code").first()
        )
        if record is None:
            raise CommandError("Falta la ficha de procedencia de FMA en el registro.")
        if record.checksum_sha256 != FMA_RELEASE["sha256"]:
            raise CommandError(
                f"{record.code} no registra el archivo de FMA usado (suma SHA-256 distinta). "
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

    @staticmethod
    def _create_nerve(
        entry: dict[str, Any],
        names: dict[str, Any],
        sources: dict[str, BibliographicSource],
        editor: User,
        verifier: User,
    ) -> AnatomicalStructure:
        description = nerve_description(entry["type"], entry["paired"])
        structure = AnatomicalStructure.objects.create(
            structure_type=StructureType(entry["type"]),
            layer=AnatomicalLayer.NERVES,
            precision_level=PrecisionLevel.MAIN,
            description_es=description["es"],
            description_en=description["en"],
            is_fictitious=False,
            created_by=editor,
        )
        rows = [
            (NameLanguage.ES, NameType.PREFERRED, names["es"], None, ""),
            *((NameLanguage.ES, NameType.SYNONYM, text, None, "") for text in names["synonyms_es"]),
            (
                NameLanguage.EN,
                NameType.PREFERRED,
                entry["label"],
                sources["database"],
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
        StructureSystem.objects.create(
            structure=structure, system_id="peripheral-nervous", is_primary=True
        )
        StructureExternalId.objects.create(
            structure=structure,
            system=ExternalIdSystem.FMA,
            value=entry["fma"],
            notes="FMA 5.1.0: nervio con nombre de la inervación, sin malla en BodyParts3D 4.0.",
        )
        AnatomicalCitation.objects.create(
            source=sources["database"],
            structure=structure,
            scope="Concepto, nombre en inglés e inervación",
            locator=f"FMA 5.1.0 · {entry['fma']}",
        )
        AnatomicalCitation.objects.create(
            source=sources["article"], structure=structure, scope="Modelo de referencia (FMA)"
        )
        structure = apply_transition(structure, EditorialAction.SUBMIT, editor)
        structure = apply_transition(structure, EditorialAction.VERIFY, verifier)
        return apply_transition(structure, EditorialAction.PUBLISH, verifier)

    @staticmethod
    def _exists(type_code: str, source: AnatomicalStructure, target: AnatomicalStructure) -> bool:
        pairs = [(source, target)]
        if type_code in SYMMETRIC_RELATIONSHIP_TYPES:
            pairs.append((target, source))
        return any(
            StructureRelationship.objects.filter(
                relationship_type_id=type_code, source=first, target=second
            ).exists()
            for first, second in pairs
        )

    @staticmethod
    def _create(
        entry: dict[str, Any],
        source: AnatomicalStructure,
        target: AnatomicalStructure,
        sources: dict[str, BibliographicSource],
        editor: User,
        verifier: User,
    ) -> StructureRelationship:
        relationship = StructureRelationship(
            source=source,
            relationship_type_id=entry["type"],
            target=target,
            modality=entry.get("modality", ""),
            is_fictitious=False,
            created_by=editor,
        )
        relationship.full_clean()
        relationship.save()
        first = entry["evidence"][0]
        locator = (
            f"FMA {FMA_RELEASE['version']} · {first['subject']} {first['property']} "
            f"{first['object']}"
        )
        AnatomicalCitation.objects.create(
            source=sources["database"],
            relationship=relationship,
            scope=f"Relación ({first['property']})",
            locator=locator[:LOCATOR_MAX],
            note=(
                "Aserciones de FMA que la respaldan:\n"
                f"{evidence_lines(entry['evidence'])}\n"
                "Las clases con lado se asignan a la estructura genérica y, si el objeto no es "
                "una estructura del proyecto, se sigue el camino indicado (ADR 0036)."
            ),
        )
        AnatomicalCitation.objects.create(
            source=sources["article"],
            relationship=relationship,
            scope="Modelo de referencia (FMA)",
        )
        relationship = apply_transition(relationship, EditorialAction.SUBMIT, editor)
        relationship = apply_transition(relationship, EditorialAction.VERIFY, verifier)
        return apply_transition(relationship, EditorialAction.PUBLISH, verifier)
