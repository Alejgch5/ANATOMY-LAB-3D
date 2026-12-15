"""Importa y publica las relaciones de FMA 5.1.0 entre estructuras ya publicadas (ADR 0036).

Lee ``apps/anatomy/data/fma/fma_relations.json`` (lo genera ``extract_fma_relations``) y crea
cada relación por el flujo editorial de cuatro ojos: ``--editor`` envía; ``--verifier``
verifica y publica. Cada relación cita la base de datos FMA (con las aserciones que la
respaldan) y el artículo de referencia del modelo. La revisión académica queda pendiente y no
bloquea la integración (ADR 0032).

Antes, la ficha de procedencia de FMA (PRV-0005 en una base de datos nueva; se busca por su
fuente) debe estar aprobada por un administrador del sistema (en la administración o con
``--approver``) y registrar el mismo archivo de FMA (suma SHA-256).

Solo se importan las relaciones cuyos dos extremos existen ya como estructuras del proyecto
(identificador externo FMA): las demás se cuentan y se omiten. Es idempotente: una relación
del mismo tipo entre las mismas estructuras no se vuelve a crear.
"""

import json
from pathlib import Path
from typing import Any

from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from apps.accounts.models import User
from apps.accounts.roles import RoleCode
from apps.assets.choices import ProvenanceStatus
from apps.assets.models import ProvenanceRecord
from apps.assets.services import AssetError, approve_provenance
from apps.core.editorial import EditorialAction
from apps.references.models import BibliographicSource, SourceType

from ...choices import ExternalIdSystem
from ...fma.release import FMA_ARTICLE, FMA_RELEASE
from ...models import (
    AnatomicalCitation,
    AnatomicalStructure,
    StructureExternalId,
    StructureRelationship,
)
from ...rules import SYMMETRIC_RELATIONSHIP_TYPES
from ...services.editorial import EditorialError, apply_transition, is_editor
from .extract_fma_relations import RELATIONS_FILE

LOCATOR_MAX = 120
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


def evidence_lines(evidence: list[dict[str, str]]) -> str:
    return "\n".join(
        f"{item['subject']} «{item['subject_label']}» {item['property']} "
        f"{item['object']} «{item['object_label']}»"
        for item in evidence
    )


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
        created = existing = missing = 0
        try:
            with transaction.atomic():
                self._provenance(approver)
                sources = self._sources(editor)
                for entry in document["relationships"]:
                    source = structures.get(entry["source"])
                    target = structures.get(entry["target"])
                    if source is None or target is None:
                        missing += 1
                        continue
                    if self._exists(entry["type"], source, target):
                        existing += 1
                        continue
                    self._create(entry, source, target, sources, editor, verifier)
                    created += 1
        except (EditorialError, AssetError) as exc:
            raise CommandError("; ".join(exc.messages)) from exc

        self.stdout.write(
            self.style.SUCCESS(
                f"FMA {FMA_RELEASE['version']}: {created} relaciones nuevas publicadas "
                f"({existing} ya existían; {missing} omitidas porque falta alguna estructura). "
                "Revisión académica: pendiente."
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
    def _sources(editor: User) -> dict[str, BibliographicSource]:
        database = BibliographicSource.objects.filter(
            url=FMA_RELEASE["url"], is_fictitious=False
        ).first() or BibliographicSource.objects.create(
            source_type=SourceType.DATABASE,
            title=FMA_RELEASE["name"],
            authors=FMA_RELEASE["holder"],
            edition=FMA_RELEASE["version"],
            publisher=FMA_RELEASE["holder"],
            url=FMA_RELEASE["url"],
            accessed_at=FMA_RELEASE["retrieved_on"],
            language="en",
            notes=(
                f"Licencia {FMA_RELEASE['license']} (archivo LICENSE de la versión, SHA-256 "
                f"{FMA_RELEASE['license_file']['sha256']}). Archivos del servidor oficial "
                f"fechados el {FMA_RELEASE['published_on']}. Atribución: "
                f"{FMA_RELEASE['attribution']}"
            ),
            created_by=editor,
        )
        article = BibliographicSource.objects.filter(
            doi__iexact=FMA_ARTICLE["doi"]
        ).first() or BibliographicSource.objects.create(
            source_type=SourceType.JOURNAL_ARTICLE,
            title=FMA_ARTICLE["title"],
            authors=FMA_ARTICLE["authors"],
            journal=FMA_ARTICLE["journal"],
            year=FMA_ARTICLE["year"],
            volume=FMA_ARTICLE["volume"],
            issue=FMA_ARTICLE["issue"],
            pages=FMA_ARTICLE["pages"],
            doi=FMA_ARTICLE["doi"],
            pmid=FMA_ARTICLE["pmid"],
            language="en",
            notes="Artículo de referencia del Foundational Model of Anatomy.",
            created_by=editor,
        )
        return {"database": database, "article": article}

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
                "Las clases con lado se asignan a la estructura genérica (ADR 0036)."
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
