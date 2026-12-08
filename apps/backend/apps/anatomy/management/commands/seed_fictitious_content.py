"""Crea una pequeña red de contenido FICTICIO publicado para desarrollar el visor 3D.

Todo lleva el prefijo [FICTICIO]/[FICTITIOUS] y la marca ``is_fictitious``: no es
contenido anatómico real ni puede publicarse en producción (el comando se niega a
ejecutarse si ANATOMY_ALLOW_FICTITIOUS_CONTENT no está activado).

El activo 3D es el modelo geométrico ficticio de tools/asset-pipeline: sus archivos
(HIGH y LOW), tamaños, sumas SHA-256 y nodos mapeados se leen de fictitious_model.json,
que escribe el propio generador.

    python manage.py seed_fictitious_content [--reset]
"""

import json
import secrets
from pathlib import Path
from typing import Any

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from apps.accounts.models import User
from apps.accounts.roles import RoleCode
from apps.accounts.services import assign_role
from apps.assets.choices import Laterality, MappingStatus, MaterialType, TriState
from apps.assets.models import AnatomicalAsset, AssetFile, AssetStructureMapping, ProvenanceRecord
from apps.assets.services import approve_asset, approve_provenance, set_mapping_status
from apps.core.editorial import EditorialAction

from ...choices import NameLanguage, NameType
from ...models import (
    AnatomicalCitation,
    AnatomicalLandmark,
    AnatomicalStructure,
    AnatomicalVariant,
    BoneDetail,
    ContentVersion,
    JointDetail,
    MuscleDetail,
    StructureHierarchy,
    StructureName,
    StructureRegion,
    StructureRelationship,
    StructureSystem,
)
from ...services.editorial import apply_transition

ACCOUNTS = (
    ("editora.ficticia@example.com", "Elena", RoleCode.ANATOMY_EDITOR),
    ("revisor.ficticio@example.com", "Ramón", RoleCode.ANATOMY_EDITOR),
    ("sistemas.ficticio@example.com", "Sofía", RoleCode.SYSTEM_ADMIN),
)

# Cada fila: clave, etiqueta en español, etiqueta en inglés, tipo, sistema, región y capa 3D
# ("" = la capa por defecto del tipo).
STRUCTURES = (
    ("bone_a", "Hueso de ejemplo A", "Example bone A", "BONE", "skeletal", "arm", ""),
    ("bone_b", "Hueso de ejemplo B", "Example bone B", "BONE", "skeletal", "forearm", ""),
    ("joint", "Articulación de ejemplo", "Example joint", "JOINT", "articular", "elbow", ""),
    (
        "compartment",
        "Compartimento de ejemplo",
        "Example compartment",
        "COMPARTMENT",
        "muscular",
        "arm",
        "",
    ),
    ("muscle", "Músculo de ejemplo", "Example muscle", "MUSCLE", "muscular", "arm", ""),
    ("nerve", "Nervio de ejemplo", "Example nerve", "NERVE", "peripheral-nervous", "arm", ""),
    ("artery", "Arteria de ejemplo", "Example artery", "ARTERY", "cardiovascular", "arm", ""),
    ("vein", "Vena de ejemplo", "Example vein", "VEIN", "cardiovascular", "arm", ""),
    ("fascia", "Fascia de ejemplo", "Example fascia", "FASCIA", "muscular", "arm", ""),
    ("skin", "Piel de ejemplo", "Example skin", "TISSUE", "integumentary", "arm", "SKIN"),
)

# Cada fila: origen, tipo de relación, destino y calificador.
RELATIONSHIPS = (
    ("nerve", "INNERVATES", "muscle", "MOTOR"),
    ("artery", "SUPPLIES", "muscle", ""),
    ("muscle", "ORIGINATES_FROM", "bone_a", ""),
    ("muscle", "INSERTS_INTO", "bone_b", ""),
    ("bone_a", "ARTICULATES_WITH", "bone_b", ""),
    ("muscle", "LOCATED_IN", "compartment", ""),
    ("muscle", "DRAINS_TO", "vein", "VENOUS"),
    ("skin", "SUPERFICIAL_TO", "fascia", ""),
    ("fascia", "SUPERFICIAL_TO", "muscle", ""),
)

# Archivos y nodos del modelo geométrico ficticio (lo escribe tools/asset-pipeline).
MODEL_DATA = Path(__file__).with_name("fictitious_model.json")


class Command(BaseCommand):
    help = "Crea contenido anatómico FICTICIO publicado (solo desarrollo y pruebas)."

    def add_arguments(self, parser) -> None:
        parser.add_argument(
            "--reset", action="store_true", help="Borra antes todo el contenido ficticio."
        )

    def handle(self, *args: Any, **options: Any) -> None:
        if not settings.ANATOMY_ALLOW_FICTITIOUS_CONTENT:
            raise CommandError(
                "ANATOMY_ALLOW_FICTITIOUS_CONTENT está desactivado: este entorno no admite "
                "datos ficticios."
            )
        if options["reset"]:
            self._reset()
        elif AnatomicalStructure.objects.filter(is_fictitious=True).exists():
            raise CommandError("Ya existe contenido ficticio. Usa --reset para recrearlo.")
        with transaction.atomic():
            editor, reviewer, admin = self._accounts()
            self._content(editor, reviewer, admin)
        self.stdout.write(self.style.SUCCESS("Contenido ficticio creado y publicado."))

    # --- Cuentas ------------------------------------------------------------------------------

    def _accounts(self) -> list[User]:
        users = []
        for email, first_name, role in ACCOUNTS:
            user = User.objects.filter(email=email).first()
            if user is None:
                password = secrets.token_urlsafe(12)
                user = User.objects.create_user(
                    email=email, password=password, first_name=first_name, last_name="Ficticia"
                )
                self.stdout.write(f"Cuenta de desarrollo: {email} · contraseña: {password}")
            assign_role(user, role)
            users.append(user)
        return users

    # --- Contenido ------------------------------------------------------------------------------

    def _content(self, editor: User, reviewer: User, admin: User) -> None:
        from apps.references.models import BibliographicSource, SourceType

        source = BibliographicSource.objects.create(
            source_type=SourceType.BOOK,
            title="[FICTICIO] Manual de ejemplo para desarrollo",
            authors="Autoría Ficticia",
            year=2026,
            url="https://example.com/manual-ficticio",
            is_fictitious=True,
            created_by=editor,
        )
        structures = {
            key: self._structure(label_es, label_en, kind, system, region, layer, source, editor)
            for key, label_es, label_en, kind, system, region, layer in STRUCTURES
        }
        landmark = AnatomicalLandmark.objects.create(
            structure=structures["bone_a"],
            landmark_type="PROCESS",
            name_es="[FICTICIO] Accidente de ejemplo",
            name_en="[FICTITIOUS] Example landmark",
        )
        BoneDetail.objects.create(structure=structures["bone_a"], bone_shape="LONG")
        JointDetail.objects.create(structure=structures["joint"], joint_class="SYNOVIAL")
        MuscleDetail.objects.create(
            structure=structures["muscle"],
            action_es="[FICTICIO] Acción de ejemplo, sin valor anatómico.",
            action_en="[FICTITIOUS] Example action, with no anatomical value.",
        )
        variant = AnatomicalVariant.objects.create(
            structure=structures["muscle"],
            title_es="[FICTICIO] Variante de ejemplo",
            title_en="[FICTITIOUS] Example variant",
            description_es="[FICTICIO] Descripción de una variante inexistente.",
        )
        AnatomicalCitation.objects.create(
            source=source, structure=structures["muscle"], variant=variant, locator="p. 1"
        )
        StructureHierarchy.objects.create(parent=structures["joint"], child=structures["bone_a"])
        for structure in structures.values():
            self._publish(structure, editor, reviewer)

        for source_key, type_code, target_key, modality in RELATIONSHIPS:
            relationship = StructureRelationship.objects.create(
                source=structures[source_key],
                target=structures[target_key],
                relationship_type_id=type_code,
                modality=modality,
                target_landmark=landmark if type_code == "ORIGINATES_FROM" else None,
                is_fictitious=True,
                created_by=editor,
            )
            AnatomicalCitation.objects.create(source=source, relationship=relationship)
            self._publish(relationship, editor, reviewer)

        self._asset(structures, editor, admin)

    def _structure(
        self, label_es, label_en, kind, system, region, layer, source, editor
    ) -> AnatomicalStructure:
        structure = AnatomicalStructure.objects.create(
            structure_type=kind,
            layer=layer,
            description_es=f"[FICTICIO] {label_es}: estructura de prueba sin valor anatómico.",
            description_en=f"[FICTITIOUS] {label_en}: test structure with no anatomical value.",
            is_fictitious=True,
            created_by=editor,
        )
        for language, text in (
            (NameLanguage.ES, f"[FICTICIO] {label_es}"),
            (NameLanguage.EN, f"[FICTITIOUS] {label_en}"),
        ):
            StructureName.objects.create(
                structure=structure, language=language, name_type=NameType.PREFERRED, text=text
            )
        StructureSystem.objects.create(structure=structure, system_id=system, is_primary=True)
        StructureRegion.objects.create(structure=structure, region_id=region, is_primary=True)
        AnatomicalCitation.objects.create(source=source, structure=structure)
        return structure

    @staticmethod
    def _publish(unit: Any, editor: User, reviewer: User) -> None:
        unit = apply_transition(unit, EditorialAction.SUBMIT, editor)
        unit = apply_transition(unit, EditorialAction.VERIFY, reviewer)
        apply_transition(unit, EditorialAction.PUBLISH, reviewer)

    def _asset(self, structures: dict[str, AnatomicalStructure], editor: User, admin: User) -> None:
        provenance = ProvenanceRecord.objects.create(
            material="[FICTICIO] Modelo de ejemplo del brazo",
            material_type=MaterialType.MODEL_3D,
            author="Autoría Ficticia",
            source_url="https://example.com/modelo-ficticio",
            license_name="[FICTICIO] Licencia de prueba",
            license_url="https://example.com/licencia-ficticia",
            attribution_text="[FICTICIO] Modelo de prueba sin valor anatómico.",
            commercial_use=TriState.YES,
            share_alike=TriState.NO,
            material_version="0.0.1",
            is_fictitious=True,
            created_by=editor,
        )
        approve_provenance(provenance, admin, note="Datos ficticios de desarrollo.")
        model = json.loads(MODEL_DATA.read_text(encoding="utf-8"))
        # Modelo de varias capas: sin capa única (layer vacío).
        asset = AnatomicalAsset.objects.create(
            title="[FICTICIO] Modelo de ejemplo del brazo",
            region_id="arm",
            provenance=provenance,
            proposed_by=editor,
            is_fictitious=True,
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
        approve_asset(asset, editor)
        for item in model["nodes"]:
            mapping = AssetStructureMapping.objects.create(
                asset=asset,
                node_name=item["node"],
                structure=structures[item["structure"]],
                laterality=Laterality(item["laterality"]),
            )
            set_mapping_status(mapping, editor, MappingStatus.VERIFIED)

    # --- Limpieza ---------------------------------------------------------------------------

    def _reset(self) -> None:
        from apps.references.models import BibliographicSource

        with transaction.atomic():
            structures = AnatomicalStructure.objects.filter(is_fictitious=True)
            structure_ids = list(structures.values_list("pk", flat=True))
            relationships = StructureRelationship.objects.filter(is_fictitious=True)
            relationship_ids = list(relationships.values_list("pk", flat=True))
            AnatomicalAsset.objects.filter(is_fictitious=True).delete()
            relationships.delete()
            StructureHierarchy.objects.filter(child_id__in=structure_ids).delete()
            structures.delete()
            ContentVersion.objects.filter(entity_id__in=structure_ids + relationship_ids).delete()
            BibliographicSource.objects.filter(is_fictitious=True).delete()
            ProvenanceRecord.objects.filter(is_fictitious=True).delete()
        self.stdout.write("Contenido ficticio anterior eliminado.")
