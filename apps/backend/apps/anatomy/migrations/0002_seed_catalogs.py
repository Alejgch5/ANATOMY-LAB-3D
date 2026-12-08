"""Catálogos iniciales del documento maestro (secciones 6.1, 6.2, 6.3 y 7.3).

- Los nombres en español son los del documento maestro; los ingleses, su traducción
  para la interfaz bilingüe. Los latinos quedan vacíos hasta confirmar la licencia de
  la terminología y revisarlos (docs/LICENSING.md).
- La jerarquía de regiones sigue la agrupación del documento maestro y es provisional
  hasta la revisión anatómica.
- Los 20 tipos de relación del documento maestro se guardan como 15 tipos canónicos con
  su inverso, más ANASTOMOSES_WITH (ampliación justificada; ADR 0014).
"""

from django.db import migrations

SYSTEMS = (
    ("skeletal", "Sistema óseo", "Skeletal system"),
    ("articular", "Sistema articular", "Articular system"),
    ("muscular", "Sistema muscular", "Muscular system"),
    ("central-nervous", "Sistema nervioso central", "Central nervous system"),
    ("peripheral-nervous", "Sistema nervioso periférico", "Peripheral nervous system"),
    ("cardiovascular", "Sistema cardiovascular", "Cardiovascular system"),
    ("lymphatic", "Sistema linfático", "Lymphatic system"),
    ("respiratory", "Sistema respiratorio", "Respiratory system"),
    ("digestive", "Sistema digestivo", "Digestive system"),
    ("urinary", "Sistema urinario", "Urinary system"),
    ("endocrine", "Sistema endocrino", "Endocrine system"),
    ("male-reproductive", "Sistema reproductor masculino", "Male reproductive system"),
    ("female-reproductive", "Sistema reproductor femenino", "Female reproductive system"),
    ("integumentary", "Sistema tegumentario", "Integumentary system"),
    ("sense-organs", "Órganos de los sentidos", "Sense organs"),
)

# (código, español, inglés, región padre)
REGIONS = (
    ("head", "Cabeza", "Head", None),
    ("skull", "Cráneo", "Skull", "head"),
    ("face", "Cara", "Face", "head"),
    ("neck", "Cuello", "Neck", None),
    ("back", "Dorso", "Back", None),
    ("vertebral-column", "Columna vertebral", "Vertebral column", "back"),
    ("thorax", "Tórax", "Thorax", None),
    ("abdomen", "Abdomen", "Abdomen", None),
    ("pelvis", "Pelvis", "Pelvis", None),
    ("perineum", "Periné", "Perineum", None),
    ("upper-limb", "Miembro superior", "Upper limb", None),
    ("shoulder", "Hombro", "Shoulder", "upper-limb"),
    ("arm", "Brazo", "Arm", "upper-limb"),
    ("elbow", "Codo", "Elbow", "upper-limb"),
    ("forearm", "Antebrazo", "Forearm", "upper-limb"),
    ("wrist", "Muñeca", "Wrist", "upper-limb"),
    ("hand", "Mano", "Hand", "upper-limb"),
    ("lower-limb", "Miembro inferior", "Lower limb", None),
    ("hip", "Cadera", "Hip", "lower-limb"),
    ("thigh", "Muslo", "Thigh", "lower-limb"),
    ("knee", "Rodilla", "Knee", "lower-limb"),
    ("leg", "Pierna", "Leg", "lower-limb"),
    ("ankle", "Tobillo", "Ankle", "lower-limb"),
    ("foot", "Pie", "Foot", "lower-limb"),
)

DISCIPLINES = (
    ("general", "Anatomía general", "General anatomy"),
    ("descriptive", "Anatomía descriptiva", "Descriptive anatomy"),
    ("systematic", "Anatomía sistemática", "Systematic anatomy"),
    ("regional", "Anatomía regional", "Regional anatomy"),
    ("topographic", "Anatomía topográfica", "Topographic anatomy"),
    ("functional", "Anatomía funcional", "Functional anatomy"),
    ("neuroanatomy", "Neuroanatomía", "Neuroanatomy"),
    ("surface", "Anatomía de superficie", "Surface anatomy"),
    ("sectional", "Anatomía seccional", "Sectional anatomy"),
    ("radiological", "Anatomía radiológica", "Radiological anatomy"),
    ("clinical", "Anatomía clínica", "Clinical anatomy"),
    ("applied", "Anatomía aplicada", "Applied anatomy"),
    ("variations", "Variaciones anatómicas", "Anatomical variations"),
)

F, S, T = "FUNCTIONAL", "STRUCTURAL", "TOPOGRAPHIC"
# (código, inverso, categoría, simétrico, etiqueta es, etiqueta en, inversa es, inversa en)
RELATIONSHIP_TYPES = (
    (
        "INNERVATES",
        "INNERVATED_BY",
        F,
        False,
        "inerva",
        "innervates",
        "inervado por",
        "innervated by",
    ),
    ("SUPPLIES", "IRRIGATED_BY", F, False, "irriga", "supplies", "irrigado por", "supplied by"),
    (
        "DRAINS_TO",
        "RECEIVES_DRAINAGE_FROM",
        F,
        False,
        "drena en",
        "drains to",
        "recibe el drenaje de",
        "receives drainage from",
    ),
    (
        "ORIGINATES_FROM",
        "GIVES_ORIGIN_TO",
        S,
        False,
        "se origina en",
        "originates from",
        "da origen a",
        "gives origin to",
    ),
    (
        "INSERTS_INTO",
        "RECEIVES_INSERTION_OF",
        S,
        False,
        "se inserta en",
        "inserts into",
        "recibe la inserción de",
        "receives the insertion of",
    ),
    (
        "ATTACHED_TO",
        "HAS_ATTACHED",
        S,
        False,
        "se une a",
        "attached to",
        "tiene unido",
        "has attached",
    ),
    (
        "BRANCH_OF",
        "HAS_BRANCH",
        S,
        False,
        "es rama de",
        "branch of",
        "da la rama",
        "gives off the branch",
    ),
    (
        "CONTINUES_AS",
        "CONTINUATION_OF",
        S,
        False,
        "continúa como",
        "continues as",
        "es continuación de",
        "continuation of",
    ),
    (
        "ARTICULATES_WITH",
        "ARTICULATES_WITH",
        S,
        True,
        "se articula con",
        "articulates with",
        "se articula con",
        "articulates with",
    ),
    (
        "ANASTOMOSES_WITH",
        "ANASTOMOSES_WITH",
        S,
        True,
        "se anastomosa con",
        "anastomoses with",
        "se anastomosa con",
        "anastomoses with",
    ),
    ("LOCATED_IN", "CONTAINS", T, False, "se sitúa en", "located in", "contiene", "contains"),
    (
        "PASSES_THROUGH",
        "TRAVERSED_BY",
        T,
        False,
        "pasa por",
        "passes through",
        "es atravesado por",
        "traversed by",
    ),
    (
        "ADJACENT_TO",
        "ADJACENT_TO",
        T,
        True,
        "es adyacente a",
        "adjacent to",
        "es adyacente a",
        "adjacent to",
    ),
    (
        "SUPERFICIAL_TO",
        "DEEP_TO",
        T,
        False,
        "es superficial a",
        "superficial to",
        "es profundo a",
        "deep to",
    ),
    ("MEDIAL_TO", "LATERAL_TO", T, False, "es medial a", "medial to", "es lateral a", "lateral to"),
    (
        "ANTERIOR_TO",
        "POSTERIOR_TO",
        T,
        False,
        "es anterior a",
        "anterior to",
        "es posterior a",
        "posterior to",
    ),
)


def seed(apps, schema_editor):
    AnatomicalSystem = apps.get_model("anatomy", "AnatomicalSystem")
    AnatomicalRegion = apps.get_model("anatomy", "AnatomicalRegion")
    AnatomicalDiscipline = apps.get_model("anatomy", "AnatomicalDiscipline")
    RelationshipType = apps.get_model("anatomy", "RelationshipType")

    for order, (code, name_es, name_en) in enumerate(SYSTEMS, start=1):
        AnatomicalSystem.objects.update_or_create(
            code=code, defaults={"name_es": name_es, "name_en": name_en, "display_order": order}
        )
    for order, (code, name_es, name_en, parent) in enumerate(REGIONS, start=1):
        AnatomicalRegion.objects.update_or_create(
            code=code,
            defaults={
                "name_es": name_es,
                "name_en": name_en,
                "display_order": order,
                "parent_id": parent,
            },
        )
    for order, (code, name_es, name_en) in enumerate(DISCIPLINES, start=1):
        AnatomicalDiscipline.objects.update_or_create(
            code=code, defaults={"name_es": name_es, "name_en": name_en, "display_order": order}
        )
    for order, row in enumerate(RELATIONSHIP_TYPES, start=1):
        code, inverse, category, symmetric, label_es, label_en, inv_es, inv_en = row
        RelationshipType.objects.update_or_create(
            code=code,
            defaults={
                "inverse_code": inverse,
                "category": category,
                "is_symmetric": symmetric,
                "label_es": label_es,
                "label_en": label_en,
                "inverse_label_es": inv_es,
                "inverse_label_en": inv_en,
                "display_order": order * 10,
            },
        )


def unseed(apps, schema_editor):
    apps.get_model("anatomy", "RelationshipType").objects.filter(
        code__in=[row[0] for row in RELATIONSHIP_TYPES]
    ).delete()
    apps.get_model("anatomy", "AnatomicalDiscipline").objects.filter(
        code__in=[row[0] for row in DISCIPLINES]
    ).delete()
    AnatomicalRegion = apps.get_model("anatomy", "AnatomicalRegion")
    AnatomicalRegion.objects.filter(
        code__in=[row[0] for row in REGIONS], parent__isnull=False
    ).delete()
    AnatomicalRegion.objects.filter(code__in=[row[0] for row in REGIONS]).delete()
    apps.get_model("anatomy", "AnatomicalSystem").objects.filter(
        code__in=[row[0] for row in SYSTEMS]
    ).delete()


class Migration(migrations.Migration):
    dependencies = [("anatomy", "0001_initial")]

    operations = [migrations.RunPython(seed, unseed)]
