"""Crea una pequeña red de contenido FICTICIO publicado para desarrollar el atlas y el visor 3D.

Todo lleva el prefijo [FICTICIO]/[FICTITIOUS] y la marca ``is_fictitious``: no es
contenido anatómico real ni puede publicarse en producción (el comando se niega a
ejecutarse si ANATOMY_ALLOW_FICTITIOUS_CONTENT no está activado).

La red cubre lo que necesita la primera demostración funcional (Fase 4): fichas con los
atributos de cada tipo (trayecto del nervio, acción de los músculos, detalles de la
articulación...), un nervio que inerva dos músculos y la piel, relaciones topográficas,
un plexo que no está en el modelo 3D y bibliografía.

El activo 3D es el modelo geométrico ficticio de tools/asset-pipeline: sus archivos
(HIGH y LOW), tamaños, sumas SHA-256 y nodos mapeados se leen de fictitious_model.json,
que escribe el propio generador, igual que el esquema PNG de la biblioteca.

Para la Fase 5 añade dos lecciones, un recorrido guiado y una disección guiada, publicados
con el flujo editorial. El orden de la disección es un ejemplo para desarrollar el visor:
no es un protocolo de disección validado.

Para el laboratorio de evaluación (Fase 6) añade dos evaluaciones publicadas sobre el modelo
ficticio, una práctica y un spotter cronometrado, y un caso clínico inventado (ADR 0040).

    python manage.py seed_fictitious_content [--reset]
"""

import json
import secrets
from pathlib import Path
from typing import Any

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils import timezone

from apps.accounts.models import User
from apps.accounts.roles import RoleCode
from apps.accounts.services import assign_role
from apps.assets.choices import (
    AssetType,
    FileFormat,
    Laterality,
    MappingStatus,
    MaterialType,
    TriState,
)
from apps.assets.models import AnatomicalAsset, AssetFile, AssetStructureMapping, ProvenanceRecord
from apps.assets.services import approve_asset, approve_provenance, set_mapping_status
from apps.core.editorial import EditorialAction

from ...choices import (
    BoneShape,
    JointClass,
    NameLanguage,
    NameType,
    NerveFiberType,
    SynovialJointSubtype,
)
from ...models import (
    AnatomicalCitation,
    AnatomicalLandmark,
    AnatomicalStructure,
    AnatomicalVariant,
    BoneDetail,
    ContentVersion,
    JointDetail,
    MuscleDetail,
    NerveDetail,
    StructureHierarchy,
    StructureName,
    StructureRegion,
    StructureRelationship,
    StructureSystem,
    VesselDetail,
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
    ("muscle", "Músculo de ejemplo A", "Example muscle A", "MUSCLE", "muscular", "arm", ""),
    ("muscle_b", "Músculo de ejemplo B", "Example muscle B", "MUSCLE", "muscular", "arm", ""),
    ("nerve", "Nervio de ejemplo", "Example nerve", "NERVE", "peripheral-nervous", "arm", ""),
    (
        "plexus",
        "Plexo de ejemplo",
        "Example plexus",
        "PLEXUS",
        "peripheral-nervous",
        "upper-limb",
        "",
    ),
    ("artery", "Arteria de ejemplo", "Example artery", "ARTERY", "cardiovascular", "arm", ""),
    ("vein", "Vena de ejemplo", "Example vein", "VEIN", "cardiovascular", "arm", ""),
    ("fascia", "Fascia de ejemplo", "Example fascia", "FASCIA", "muscular", "arm", ""),
    ("skin", "Piel de ejemplo", "Example skin", "TISSUE", "integumentary", "arm", "SKIN"),
)

# Nombres adicionales: clave, idioma, tipo de nombre y texto.
EXTRA_NAMES = (
    ("muscle", NameLanguage.LA, NameType.PREFERRED, "[FICTICIO] Musculus exempli A"),
    ("muscle", NameLanguage.ES, NameType.SYNONYM, "[FICTICIO] Músculo ejemplar anterior"),
    ("muscle", NameLanguage.EN, NameType.SYNONYM, "[FICTITIOUS] Anterior sample muscle"),
    ("muscle_b", NameLanguage.LA, NameType.PREFERRED, "[FICTICIO] Musculus exempli B"),
    ("nerve", NameLanguage.LA, NameType.PREFERRED, "[FICTICIO] Nervus exempli"),
    ("nerve", NameLanguage.ES, NameType.ABBREVIATION, "[FICTICIO] NE"),
)

# Accidentes: clave propia, estructura, tipo, nombre en español y en inglés.
LANDMARKS = (
    ("process", "bone_a", "PROCESS", "Accidente de ejemplo", "Example landmark"),
    ("face", "bone_a", "FACE", "Cara de ejemplo", "Example face"),
    ("border", "bone_a", "BORDER", "Borde de ejemplo", "Example border"),
    (
        "surface_a",
        "bone_a",
        "ARTICULAR_SURFACE",
        "Superficie articular de ejemplo A",
        "Example articular surface A",
    ),
    ("tuberosity", "bone_b", "TUBEROSITY", "Tuberosidad de ejemplo", "Example tuberosity"),
    (
        "surface_b",
        "bone_b",
        "ARTICULAR_SURFACE",
        "Superficie articular de ejemplo B",
        "Example articular surface B",
    ),
)

# Cada fila: origen, tipo de relación, destino, calificador y accidente del destino.
RELATIONSHIPS = (
    ("nerve", "INNERVATES", "muscle", "MOTOR", None),
    ("nerve", "INNERVATES", "muscle_b", "MOTOR", None),
    ("nerve", "INNERVATES", "skin", "SENSORY", None),
    ("nerve", "BRANCH_OF", "plexus", "", None),
    ("nerve", "ADJACENT_TO", "artery", "", None),
    ("artery", "SUPPLIES", "muscle", "", None),
    ("artery", "SUPPLIES", "muscle_b", "", None),
    ("muscle", "ORIGINATES_FROM", "bone_a", "", "process"),
    ("muscle", "INSERTS_INTO", "bone_b", "", "tuberosity"),
    ("muscle_b", "ORIGINATES_FROM", "bone_a", "", "face"),
    ("muscle_b", "INSERTS_INTO", "bone_b", "", None),
    ("bone_a", "ARTICULATES_WITH", "bone_b", "", None),
    ("muscle", "LOCATED_IN", "compartment", "", None),
    ("muscle_b", "LOCATED_IN", "compartment", "", None),
    ("muscle", "DRAINS_TO", "vein", "VENOUS", None),
    ("muscle_b", "DRAINS_TO", "vein", "VENOUS", None),
    ("muscle", "ANTERIOR_TO", "muscle_b", "", None),
    ("skin", "SUPERFICIAL_TO", "fascia", "", None),
    ("fascia", "SUPERFICIAL_TO", "muscle", "", None),
    ("fascia", "SUPERFICIAL_TO", "muscle_b", "", None),
)


def bilingual(es: str, en: str) -> dict[str, str]:
    """Textos de ejemplo con el prefijo obligatorio del contenido ficticio."""
    return {"es": f"[FICTICIO] {es}", "en": f"[FICTITIOUS] {en}"}


NERVE_COURSE = bilingual(
    "Trayecto de ejemplo: nace del plexo de ejemplo, desciende por la cara posterior y medial "
    "del brazo de ejemplo junto a la arteria de ejemplo y termina cerca de la articulación de "
    "ejemplo. Sin valor anatómico.",
    "Example course: arises from the example plexus, runs down the posterior and medial side of "
    "the example arm next to the example artery and ends near the example joint. No anatomical "
    "value.",
)
ARTERY_COURSE = bilingual(
    "Trayecto de ejemplo: recorre la cara anterior y medial del brazo de ejemplo, junto al nervio "
    "de ejemplo. Sin valor anatómico.",
    "Example course: runs along the anterior and medial side of the example arm, next to the "
    "example nerve. No anatomical value.",
)
VEIN_COURSE = bilingual(
    "Trayecto de ejemplo: asciende por la cara anterior y lateral del brazo de ejemplo. Sin valor "
    "anatómico.",
    "Example course: ascends along the anterior and lateral side of the example arm. No "
    "anatomical value.",
)

# Archivos y nodos del modelo geométrico ficticio (lo escribe tools/asset-pipeline).
MODEL_DATA = Path(__file__).with_name("fictitious_model.json")

# --- Aprendizaje (Fase 5) ---------------------------------------------------------------------
# Las escenas usan claves de STRUCTURES; el comando las traduce a identificadores.

IMAGE = {
    "title": "[FICTICIO] Esquema de ejemplo del brazo",
    "alt_es": (
        "[FICTICIO] Esquema geométrico de un brazo: piel, hueso, dos músculos, una "
        "articulación, un nervio, una arteria y una vena dibujados como formas simples."
    ),
    "alt_en": (
        "[FICTITIOUS] Geometric diagram of an arm: skin, bone, two muscles, a joint, a nerve, "
        "an artery and a vein drawn as simple shapes."
    ),
    "caption_es": (
        "[FICTICIO] Esquema sin valor anatómico. Piel (beige), hueso (crema), músculo A "
        "(rojo), músculo B (teja), articulación (azul claro), nervio (amarillo), arteria "
        "(rojo intenso) y vena (azul)."
    ),
    "caption_en": (
        "[FICTITIOUS] Diagram with no anatomical value. Skin (beige), bone (cream), muscle A "
        "(red), muscle B (terracotta), joint (light blue), nerve (yellow), artery (bright red) "
        "and vein (blue)."
    ),
}

LESSONS = (
    {
        "slug": "ficticio-leccion-brazo",
        "title": (
            "[FICTICIO] Lección de ejemplo: el brazo",
            "[FICTITIOUS] Example lesson: the arm",
        ),
        "summary": (
            "[FICTICIO] Presenta las estructuras del modelo de ejemplo. No es contenido "
            "anatómico validado.",
            "[FICTITIOUS] Introduces the structures of the example model. Not validated "
            "anatomical content.",
        ),
        "level": "INTRODUCTORY",
        "minutes": 10,
        "objectives": (
            "[FICTICIO] Localizar el músculo de ejemplo A en el modelo.\n"
            "[FICTICIO] Relacionar el nervio de ejemplo con los músculos que inerva."
        ),
        "key": ("muscle", "nerve"),
        "sections": (
            ("[FICTICIO] Presentación", "[FICTICIO] Texto de ejemplo de la lección.", None, False),
            (
                "[FICTICIO] El músculo de ejemplo A",
                "[FICTICIO] Texto de ejemplo sobre el músculo.\n\n[FICTICIO] Segundo párrafo.",
                {"view": "ANTERIOR", "select": ["muscle"], "focus": ["muscle"]},
                False,
            ),
            (
                "[FICTICIO] Su inervación",
                "[FICTICIO] El nervio de ejemplo inerva los dos músculos de ejemplo.",
                {"select": ["nerve", "muscle", "muscle_b"], "focus": ["nerve"]},
                False,
            ),
            ("[FICTICIO] Esquema", "[FICTICIO] Las mismas estructuras en un esquema.", None, True),
        ),
    },
    {
        "slug": "ficticio-leccion-capas",
        # Contenido complementario del plan Plus de ejemplo (ADR 0048).
        "access": "PLUS",
        "title": ("[FICTICIO] Lección de ejemplo: capas", "[FICTITIOUS] Example lesson: layers"),
        "summary": (
            "[FICTICIO] De la superficie al plano muscular del modelo de ejemplo.",
            "[FICTITIOUS] From the surface to the muscle plane of the example model.",
        ),
        "level": "INTERMEDIATE",
        "minutes": 8,
        "objectives": "[FICTICIO] Distinguir las capas del modelo de ejemplo.",
        "key": ("skin", "fascia", "muscle"),
        "sections": (
            (
                "[FICTICIO] La superficie",
                "[FICTICIO] La piel de ejemplo cubre el modelo.",
                {"view": "ANTERIOR", "dissection_level": 0, "select": ["skin"]},
                False,
            ),
            (
                "[FICTICIO] Bajo la piel",
                "[FICTICIO] Al retirar la primera capa aparece la fascia de ejemplo.",
                {"dissection_level": 1, "select": ["fascia"]},
                False,
            ),
            (
                "[FICTICIO] El plano muscular",
                "[FICTICIO] Con dos capas retiradas se ve el músculo de ejemplo A.",
                {"dissection_level": 2, "select": ["muscle"]},
                False,
            ),
        ),
    },
)

TOUR = {
    "slug": "ficticio-recorrido-nervio",
    "title": ("[FICTICIO] Recorrido de ejemplo del nervio", "[FICTITIOUS] Example nerve tour"),
    "summary": (
        "[FICTICIO] Sigue el nervio de ejemplo hasta los músculos y la piel que inerva.",
        "[FICTITIOUS] Follows the example nerve to the muscles and skin it supplies.",
    ),
    "level": "INTRODUCTORY",
    "minutes": 5,
    "key": ("nerve",),
    "stops": (
        ("nerve", "", "[FICTICIO] Punto de partida del nervio de ejemplo.", {"view": "ANTERIOR"}),
        ("muscle", "[FICTICIO] Primer músculo inervado", "[FICTICIO] Inerva el músculo A.", None),
        ("muscle_b", "[FICTICIO] Segundo músculo inervado", "[FICTICIO] Y el músculo B.", None),
        (
            "skin",
            "[FICTICIO] Territorio cutáneo",
            "[FICTICIO] Termina en la piel de ejemplo.",
            None,
        ),
    ),
}

DISSECTION = {
    "slug": "ficticio-diseccion-brazo",
    "title": ("[FICTICIO] Disección de ejemplo del brazo", "[FICTITIOUS] Example arm dissection"),
    "summary": (
        "[FICTICIO] Orden de ejemplo para desarrollar el visor: NO es un protocolo de "
        "disección validado.",
        "[FICTITIOUS] Example order to develop the viewer: NOT a validated dissection protocol.",
    ),
    "level": "INTERMEDIATE",
    "minutes": 12,
    "key": ("muscle", "nerve"),
    "steps": (
        ("[FICTICIO] Retirar la piel", "[FICTICIO] Paso de ejemplo.", ("skin",), (), "ANTERIOR"),
        (
            "[FICTICIO] Retirar la fascia",
            "[FICTICIO] Paso de ejemplo: aparece el músculo A.",
            ("fascia",),
            ("muscle",),
            None,
        ),
        (
            "[FICTICIO] Identificar el nervio y los vasos",
            "[FICTICIO] Paso de ejemplo: localiza el nervio, la arteria y la vena.",
            (),
            ("nerve", "artery", "vein"),
            None,
        ),
    ),
}

# Caso clínico de la Fase 6 (ADR 0040): todo es FICTICIO, también la clínica; no describe a
# ningún paciente ni un criterio diagnóstico real.
CASE = {
    "slug": "ficticio-caso-nervio",
    "title": ("[FICTICIO] Caso de ejemplo: el nervio de ejemplo", "[FICTITIOUS] Example case"),
    "summary": (
        "[FICTICIO] Caso inventado para desarrollar el laboratorio de evaluación.",
        "[FICTITIOUS] Made-up case to develop the assessment lab.",
    ),
    "level": "INTRODUCTORY",
    "minutes": 5,
    "key": ("nerve", "muscle"),
    "presentation": (
        "[FICTICIO] Paciente inventado que no puede contraer el músculo de ejemplo A tras un "
        "golpe ficticio en el brazo. La piel de ejemplo conserva la sensibilidad.",
        "[FICTITIOUS] Made-up patient who cannot contract example muscle A after a fictitious "
        "blow to the arm. The example skin keeps its sensitivity.",
    ),
    "questions": (
        (
            "[FICTICIO] ¿Qué estructura es la más probablemente lesionada?",
            (
                "[FICTICIO] El nervio de ejemplo",
                "[FICTICIO] El hueso de ejemplo A",
                "[FICTICIO] La vena de ejemplo",
            ),
            "a",
            "[FICTICIO] En los datos ficticios, el nervio de ejemplo inerva el músculo A.",
            "nerve",
        ),
        (
            "[FICTICIO] ¿Qué otro músculo comparte esa inervación?",
            (
                "[FICTICIO] Ninguno",
                "[FICTICIO] El músculo de ejemplo B",
                "[FICTICIO] La fascia de ejemplo",
                "[FICTICIO] La arteria de ejemplo",
            ),
            "b",
            "[FICTICIO] El nervio de ejemplo inerva también el músculo B en los datos ficticios.",
            "muscle_b",
        ),
    ),
}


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
                # Las crea el propio comando: el correo (example.com) se da por verificado.
                user = User.objects.create_user(
                    email=email,
                    password=password,
                    first_name=first_name,
                    last_name="Ficticia",
                    email_verified_at=timezone.now(),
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
        for key, language, name_type, text in EXTRA_NAMES:
            StructureName.objects.create(
                structure=structures[key], language=language, name_type=name_type, text=text
            )
        landmarks = {
            key: AnatomicalLandmark.objects.create(
                structure=structures[owner],
                landmark_type=kind,
                name_es=f"[FICTICIO] {name_es}",
                name_en=f"[FICTITIOUS] {name_en}",
                display_order=order,
            )
            for order, (key, owner, kind, name_es, name_en) in enumerate(LANDMARKS)
        }
        self._details(structures, landmarks)
        variant = AnatomicalVariant.objects.create(
            structure=structures["muscle"],
            title_es="[FICTICIO] Variante de ejemplo",
            title_en="[FICTITIOUS] Example variant",
            description_es="[FICTICIO] Descripción de una variante inexistente.",
            description_en="[FICTITIOUS] Description of a variant that does not exist.",
        )
        AnatomicalCitation.objects.create(
            source=source, structure=structures["muscle"], variant=variant, locator="p. 1"
        )
        for order, key in enumerate(("muscle", "muscle_b")):
            StructureHierarchy.objects.create(
                parent=structures["compartment"], child=structures[key], display_order=order
            )
        for structure in structures.values():
            self._publish(structure, editor, reviewer)

        for source_key, type_code, target_key, modality, landmark in RELATIONSHIPS:
            relationship = StructureRelationship.objects.create(
                source=structures[source_key],
                target=structures[target_key],
                relationship_type_id=type_code,
                modality=modality,
                target_landmark=landmarks[landmark] if landmark else None,
                is_fictitious=True,
                created_by=editor,
            )
            AnatomicalCitation.objects.create(source=source, relationship=relationship)
            self._publish(relationship, editor, reviewer)

        model = self._asset(structures, editor, admin)
        self._assessments(model, editor)
        image = self._image(structures, editor, admin)
        self._learning(structures, source, image, editor, reviewer)

    def _structure(
        self, label_es, label_en, kind, system, region, layer, source, editor
    ) -> AnatomicalStructure:
        structure = AnatomicalStructure.objects.create(
            structure_type=kind,
            layer=layer,
            description_es=f"[FICTICIO] {label_es}: estructura de prueba sin valor anatómico.",
            description_en=f"[FICTITIOUS] {label_en}: test structure with no anatomical value.",
            function_es=f"[FICTICIO] {label_es}: función de ejemplo, sin valor anatómico.",
            function_en=f"[FICTITIOUS] {label_en}: example function, with no anatomical value.",
            clinical_notes_es=(
                f"[FICTICIO] {label_es}: aplicación clínica de ejemplo, sin valor anatómico."
            ),
            clinical_notes_en=(
                f"[FICTITIOUS] {label_en}: example clinical note, with no anatomical value."
            ),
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
    def _details(
        structures: dict[str, AnatomicalStructure], landmarks: dict[str, AnatomicalLandmark]
    ) -> None:
        """Atributos propios de cada tipo (los que no son relaciones entre estructuras)."""
        for key, letter in (("muscle", "A"), ("muscle_b", "B")):
            action = bilingual(
                f"Acción de ejemplo {letter}, sin valor anatómico.",
                f"Example action {letter}, with no anatomical value.",
            )
            MuscleDetail.objects.create(
                structure=structures[key], action_es=action["es"], action_en=action["en"]
            )
        NerveDetail.objects.create(
            structure=structures["nerve"],
            roots="[FICTICIO] R1-R2",
            fiber_type=NerveFiberType.MIXED,
            trajectory_es=NERVE_COURSE["es"],
            trajectory_en=NERVE_COURSE["en"],
        )
        for key, course in (("artery", ARTERY_COURSE), ("vein", VEIN_COURSE)):
            VesselDetail.objects.create(
                structure=structures[key], trajectory_es=course["es"], trajectory_en=course["en"]
            )
        for key in ("bone_a", "bone_b"):
            BoneDetail.objects.create(structure=structures[key], bone_shape=BoneShape.LONG)
        texts = {
            name: bilingual(f"{label_es} de ejemplo.", f"Example {label_en}.")
            for name, label_es, label_en in (
                ("capsule", "Cápsula", "capsule"),
                ("axes", "Eje", "axis"),
                ("movements", "Movimientos", "movements"),
                ("stability", "Estabilidad", "stability"),
            )
        }
        joint = JointDetail.objects.create(
            structure=structures["joint"],
            joint_class=JointClass.SYNOVIAL,
            synovial_subtype=SynovialJointSubtype.HINGE,
            **{
                f"{name}_{language}": text[language]
                for name, text in texts.items()
                for language in ("es", "en")
            },
        )
        joint.articular_surfaces.add(landmarks["surface_a"], landmarks["surface_b"])

    @staticmethod
    def _publish(unit: Any, editor: User, reviewer: User) -> None:
        unit = apply_transition(unit, EditorialAction.SUBMIT, editor)
        unit = apply_transition(unit, EditorialAction.VERIFY, reviewer)
        apply_transition(unit, EditorialAction.PUBLISH, reviewer)

    def _asset(
        self, structures: dict[str, AnatomicalStructure], editor: User, admin: User
    ) -> AnatomicalAsset:
        provenance = ProvenanceRecord.objects.create(
            material="[FICTICIO] Modelo de ejemplo del brazo",
            material_type=MaterialType.MODEL_3D,
            author="Autoría Ficticia",
            source_url="https://example.com/modelo-ficticio",
            license_name="[FICTICIO] Licencia de prueba",
            license_url="https://example.com/licencia-ficticia",
            attribution_text="[FICTICIO] Modelo de prueba sin valor anatómico.",
            modifications="[FICTICIO] Ninguna: el modelo lo genera el propio proyecto.",
            commercial_use=TriState.YES,
            share_alike=TriState.NO,
            redistribution=TriState.YES,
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
        return asset

    def _assessments(self, asset: AnatomicalAsset, editor: User) -> None:
        from apps.assessments.choices import AssessmentMode, QuestionKind
        from apps.assessments.models import Assessment

        now = timezone.now()
        common = {
            "asset": asset,
            "is_published": True,
            "published_at": now,
            "created_by": editor,
            "is_fictitious": True,
        }
        Assessment.objects.create(
            slug="practica-ficticia-del-brazo",
            title_es="[FICTICIO] Práctica de ejemplo del brazo",
            title_en="[FICTITIOUS] Example arm practice",
            description_es="[FICTICIO] Preguntas de sistema, región e identificación 3D "
            "generadas con los datos ficticios.",
            description_en="[FICTITIOUS] System, region and 3D identification questions "
            "generated from the fictitious data.",
            mode=AssessmentMode.PRACTICE,
            kinds=[QuestionKind.SYSTEM, QuestionKind.REGION, QuestionKind.IDENTIFY_3D],
            question_count=6,
            **common,
        )
        Assessment.objects.create(
            slug="spotter-ficticio-cronometrado",
            title_es="[FICTICIO] Spotter de ejemplo cronometrado",
            title_en="[FICTITIOUS] Example timed spotter",
            description_es="[FICTICIO] Cuatro estaciones de 45 segundos sobre el modelo ficticio.",
            description_en="[FICTITIOUS] Four 45-second stations on the fictitious model.",
            mode=AssessmentMode.EXAM,
            kinds=[QuestionKind.SPOTTER],
            question_count=4,
            time_limit_minutes=10,
            station_seconds=45,
            passing_percent=50,
            **common,
        )

    def _image(
        self, structures: dict[str, AnatomicalStructure], editor: User, admin: User
    ) -> AnatomicalAsset:
        """Esquema PNG de la biblioteca: activo de tipo imagen con su leyenda mapeada."""
        provenance = ProvenanceRecord.objects.create(
            material="[FICTICIO] Esquema de ejemplo del brazo",
            material_type=MaterialType.IMAGE,
            author="Autoría Ficticia",
            source_url="https://example.com/esquema-ficticio",
            license_name="[FICTICIO] Licencia de prueba",
            license_url="https://example.com/licencia-ficticia",
            attribution_text="[FICTICIO] Esquema de prueba sin valor anatómico.",
            modifications="[FICTICIO] Ninguna: el esquema lo genera el propio proyecto.",
            commercial_use=TriState.YES,
            share_alike=TriState.NO,
            redistribution=TriState.YES,
            material_version="0.0.1",
            is_fictitious=True,
            created_by=editor,
        )
        approve_provenance(provenance, admin, note="Datos ficticios de desarrollo.")
        data = json.loads(MODEL_DATA.read_text(encoding="utf-8"))["images"][0]
        image = AnatomicalAsset.objects.create(
            title=IMAGE["title"],
            asset_type=AssetType.IMAGE,
            region_id="arm",
            alt_text_es=IMAGE["alt_es"],
            alt_text_en=IMAGE["alt_en"],
            caption_es=IMAGE["caption_es"],
            caption_en=IMAGE["caption_en"],
            provenance=provenance,
            proposed_by=editor,
            is_fictitious=True,
        )
        AssetFile.objects.create(
            asset=image,
            file_format=FileFormat.PNG,
            storage_key=data["storage_key"],
            size_bytes=data["size_bytes"],
            checksum_sha256=data["checksum_sha256"],
        )
        approve_asset(image, editor)
        for entry in data["legend"]:
            mapping = AssetStructureMapping.objects.create(
                asset=image, node_name=entry["key"], structure=structures[entry["structure"]]
            )
            set_mapping_status(mapping, editor, MappingStatus.VERIFIED)
        return image

    def _learning(self, structures, source, image, editor: User, reviewer: User) -> None:
        from apps.learning.models import (
            ClinicalCase,
            ClinicalQuestion,
            DissectionGuide,
            DissectionStep,
            GuidedTour,
            LearningCitation,
            LearningItemStructure,
            Lesson,
            LessonSection,
            TourStop,
        )

        model = AnatomicalAsset.objects.get(
            title="[FICTICIO] Modelo de ejemplo del brazo", is_fictitious=True
        )

        def ids(keys) -> list[str]:
            return [str(structures[key].pk) for key in keys]

        def scene(data):
            if not data:
                return None
            return {
                key: ids(value) if key in ("focus", "select", "hide") else value
                for key, value in data.items()
            }

        def base(cls, spec, **extra):
            item = cls.objects.create(
                slug=spec["slug"],
                title_es=spec["title"][0],
                title_en=spec["title"][1],
                summary_es=spec["summary"][0],
                summary_en=spec["summary"][1],
                level=spec["level"],
                estimated_minutes=spec["minutes"],
                access=spec.get("access", "FREE"),
                region_id="arm",
                asset=model,
                is_fictitious=True,
                created_by=editor,
                **extra,
            )
            for order, key in enumerate(spec["key"]):
                LearningItemStructure.objects.create(
                    item=item, structure=structures[key], order=order
                )
            LearningCitation.objects.create(item=item, source=source, locator="cap. 1")
            return item

        for spec in LESSONS:
            lesson = base(Lesson, spec, objectives_es=spec["objectives"])
            for order, (heading, body, data, with_image) in enumerate(spec["sections"]):
                LessonSection.objects.create(
                    lesson=lesson,
                    order=order,
                    heading_es=heading,
                    body_es=body,
                    scene=scene(data),
                    image=image if with_image else None,
                )
            self._publish(lesson, editor, reviewer)

        tour = base(GuidedTour, TOUR)
        for order, (key, title, body, data) in enumerate(TOUR["stops"]):
            TourStop.objects.create(
                tour=tour,
                order=order,
                structure=structures[key],
                title_es=title,
                body_es=body,
                scene=scene(data),
            )
        self._publish(tour, editor, reviewer)

        guide = base(DissectionGuide, DISSECTION)
        for order, (title, body, remove, identify, view) in enumerate(DISSECTION["steps"]):
            step = DissectionStep.objects.create(
                guide=guide,
                order=order,
                title_es=title,
                instructions_es=body,
                scene={"view": view} if view else None,
            )
            step.remove.set([structures[key] for key in remove])
            step.identify.set([structures[key] for key in identify])
        self._publish(guide, editor, reviewer)

        case = base(
            ClinicalCase,
            CASE,
            presentation_es=CASE["presentation"][0],
            presentation_en=CASE["presentation"][1],
        )
        for order, (prompt, options, correct, explanation, key) in enumerate(CASE["questions"]):
            ClinicalQuestion.objects.create(
                case=case,
                order=order,
                prompt_es=prompt,
                **{
                    f"option_{letter}_es": text
                    for letter, text in zip("abcde", options, strict=False)
                },
                correct_option=correct,
                explanation_es=explanation,
                structure=structures[key],
            )
        self._publish(case, editor, reviewer)

    # --- Limpieza ---------------------------------------------------------------------------

    def _reset(self) -> None:
        from apps.assessments.models import Assessment, Attempt
        from apps.institutions.models import Institution
        from apps.learning.models import LearningItem
        from apps.references.models import BibliographicSource

        with transaction.atomic():
            # Los cursos ficticios protegen las actividades y evaluaciones que usan: van primero.
            Institution.objects.filter(is_fictitious=True).delete()
            Attempt.objects.filter(is_fictitious=True).delete()
            Assessment.objects.filter(is_fictitious=True).delete()
            items = LearningItem.objects.filter(is_fictitious=True)
            item_ids = list(items.values_list("pk", flat=True))
            items.delete()
            ContentVersion.objects.filter(entity_id__in=item_ids).delete()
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
