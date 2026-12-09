"""Evaluación del 9 de diciembre de 2026 de las fuentes 3D iniciales (Z-Anatomy y BodyParts3D).

Decisión del responsable del proyecto: investigar Z-Anatomy y BodyParts3D como fuentes
iniciales, documentar autor, fuente, licencia, atribución, modificaciones y permisos de
redistribución, y no incorporar material con licencia desconocida.

Solo se actualizan las fichas que siguen EN EVALUACIÓN con la nota original de la Fase 1, para
no pisar lo que haya registrado una persona. Nada se incorpora: ambas siguen en evaluación.
Detalle y fuentes en docs/licensing/PROVENANCE_REGISTER.md.
"""

import datetime

from django.db import migrations

PHASE_1_NOTE = "Revisión preliminar de la Fase 1. Nada incorporado."

EVALUATION = {
    "PRV-0001": {
        "author": (
            "Gauthier Kervyn (diseño, 3D y anatomía), Marcin Zielinski (complemento de Blender) "
            "y Lluís Vinent (desarrollo); modelo original BodyParts3D (Kousaku Okubo)"
        ),
        "license_name": "CC BY-SA",
        "license_version": "4.0",
        "license_url": "https://github.com/Z-Anatomy/Models-of-human-anatomy/blob/master/License.txt",
        "restrictions": (
            "Según License.txt, el conjunto incluye componentes con otras licencias. Quedan "
            "EXCLUIDOS: «Anatomy of the Inner Ear» (University of Dundee) CC BY-NC-SA 4.0 y "
            "«Kidney» (Lissie Cowley) CC BY-NC 4.0, por ser no comerciales, y «Brainder» y "
            "«White matter» (University of Washington), por no declarar licencia. «Cranial Nerves "
            "and Foramina» (University of Dundee, CAHID) es CC BY 4.0. El modelo base se atribuye "
            "a BodyParts3D como CC BY-SA 2.1 Japón (ver PRV-0002) y las definiciones, a Wikipedia "
            "(CC BY-SA 3.0)."
        ),
        "attribution_text": (
            "Exigida por License.txt: «BodyParts3D - The Database Center for Life Science - "
            "CC-BY-SA 2.1 Japan» y «Z-Anatomy - The libre 3D atlas of anatomy - CC-BY-SA 4.0»."
        ),
        "commercial_use": "UNKNOWN",
        "share_alike": "YES",
        "redistribution": "UNKNOWN",
        "material_version": "Rama master de Models-of-human-anatomy (sin versiones publicadas)",
        "retrieved_at": datetime.date(2026, 12, 9),
        "legal_review_notes": (
            "Pendiente: alcance de la obligación de compartir igual (CC BY-SA 4.0) en un producto "
            "freemium; las adaptaciones de los modelos se distribuirían bajo la misma licencia."
        ),
        "notes": (
            "Evaluación del 9-12-2026 sobre el README y License.txt oficiales. Falta elegir los "
            "archivos (sin los componentes excluidos) y la revisión legal. Nada incorporado."
        ),
    },
    "PRV-0002": {
        "author": (
            "The Database Center for Life Science (DBCLS), según la atribución de Z-Anatomy "
            "(por verificar en la fuente oficial)"
        ),
        "license_name": "Por verificar en la fuente oficial",
        "license_version": "",
        "restrictions": (
            "Indicios sin verificar de primera mano: según el resumen de un buscador, la página "
            "de licencia vigente declara CC BY 4.0 (actualizada el 27-02-2025) y los README "
            "archivados de 2010-2011, CC BY-SA 2.1 Japón; Z-Anatomy la atribuye como CC BY-SA "
            "2.1 Japón. No consta desde qué versión rige cada licencia. El dominio "
            "dbarchive.biosciencedbc.jp no es accesible desde el entorno de desarrollo: debe "
            "consultarlo una persona."
        ),
        "commercial_use": "UNKNOWN",
        "share_alike": "UNKNOWN",
        "redistribution": "UNKNOWN",
        "notes": (
            "Evaluación del 9-12-2026: licencia vigente y versión aplicable por verificar en "
            "lic.html. Nada incorporado."
        ),
    },
}


def evaluate(apps, schema_editor):
    ProvenanceRecord = apps.get_model("assets", "ProvenanceRecord")
    for code, fields in EVALUATION.items():
        ProvenanceRecord.objects.filter(code=code, status="EVALUATING", notes=PHASE_1_NOTE).update(
            **fields
        )


class Migration(migrations.Migration):
    dependencies = [("assets", "0003_provenance_redistribution")]

    operations = [migrations.RunPython(evaluate, migrations.RunPython.noop)]
