"""Registro de procedencia inicial: las fuentes evaluadas en la Fase 1.

Todas están EN EVALUACIÓN: no se ha incorporado ningún material. Los datos son los de
la revisión preliminar (docs/licensing/PROVENANCE_REGISTER.md) y deben verificarse de
primera mano antes de aprobar nada.
"""

from django.db import migrations

RECORDS = (
    {
        "code": "PRV-0001",
        "material": "Modelos de anatomía humana (Z-Anatomy)",
        "material_type": "MODEL_3D",
        "source_url": "https://github.com/Z-Anatomy/Models-of-human-anatomy",
        "license_name": "CC BY-SA 4.0 en su mayor parte (preliminar, por verificar)",
        "restrictions": (
            "Partes con condiciones distintas, incluidas no comerciales (NC): "
            "verificar archivo por archivo."
        ),
        "commercial_use": "UNKNOWN",
        "share_alike": "YES",
    },
    {
        "code": "PRV-0002",
        "material": "BodyParts3D",
        "material_type": "MODEL_3D",
        "author": "DBCLS (por verificar)",
        "source_url": "https://dbarchive.biosciencedbc.jp/en/bodyparts3d/download.html",
        "license_name": "CC BY-SA 2.1 JP (preliminar, no verificado de primera mano)",
        "license_url": "https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html",
        "commercial_use": "UNKNOWN",
        "share_alike": "YES",
    },
    {
        "code": "PRV-0003",
        "material": "Terminologia Anatomica (TA2)",
        "material_type": "TERMINOLOGY",
        "author": "FIPAT (por verificar)",
        "license_name": "Por confirmar",
        "restrictions": (
            "Las traducciones al español tienen derechos propios: no copiarlas sin permiso."
        ),
        "commercial_use": "UNKNOWN",
        "share_alike": "UNKNOWN",
    },
    {
        "code": "PRV-0004",
        "material": "OpenStax Anatomy and Physiology",
        "material_type": "TEXT",
        "author": "OpenStax, Rice University (por verificar)",
        "source_url": "https://openstax.org/",
        "license_name": "CC BY 4.0 (libros)",
        "license_url": "https://creativecommons.org/licenses/by/4.0/",
        "restrictions": (
            "Algunas figuras son de terceros con otras licencias: revisar el crédito de cada una."
        ),
        "commercial_use": "YES",
        "share_alike": "NO",
    },
)


def seed(apps, schema_editor):
    ProvenanceRecord = apps.get_model("assets", "ProvenanceRecord")
    for record in RECORDS:
        ProvenanceRecord.objects.update_or_create(
            code=record["code"],
            defaults={
                **record,
                "status": "EVALUATING",
                "notes": "Revisión preliminar de la Fase 1. Nada incorporado.",
            },
        )


def unseed(apps, schema_editor):
    apps.get_model("assets", "ProvenanceRecord").objects.filter(
        code__in=[record["code"] for record in RECORDS]
    ).delete()


class Migration(migrations.Migration):
    dependencies = [("assets", "0001_initial")]

    operations = [migrations.RunPython(seed, unseed)]
