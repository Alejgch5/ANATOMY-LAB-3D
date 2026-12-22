"""PRV-0005: Foundational Model of Anatomy (FMA) 5.1.0, fuente de las relaciones (ADR 0036).

Decisión del responsable del proyecto del 15-12-2026: usar FMA como fuente de las relaciones
anatómicas. La licencia (CC BY 4.0, archivo LICENSE de la versión), la versión, la autoría y el
archivo usado (con su suma SHA-256) se verificaron ese día en el servidor oficial de la
Universidad de Washington. Queda EN EVALUACIÓN: la aprobación la registra un administrador del
sistema (en la administración o con ``import_fma_relations --approver``).

El código sale de la secuencia de los códigos (PRV-0005 en una base de datos nueva) y la
ficha solo se crea si no existe ya una con la misma fuente. Detalle en
docs/licensing/PROVENANCE_REGISTER.md.
"""

import datetime

from django.db import migrations

FMA_URL = "http://sig.biostr.washington.edu/share/downloads/fma/release/latest/fma.owl"

FMA = {
    "material": "Foundational Model of Anatomy (FMA)",
    "material_type": "DATASET",
    "author": (
        "Structural Informatics Group, University of Washington (creador: Cornelius Rosse; autor "
        "principal y curador: Jose Leonardo V. Mejino Jr.)"
    ),
    "source_url": FMA_URL,
    "license_name": "CC BY",
    "license_version": "4.0",
    "license_url": "https://creativecommons.org/licenses/by/4.0/",
    "restrictions": (
        "Ninguna adicional. El directorio oficial de la versión "
        "(http://sig.biostr.washington.edu/share/downloads/fma/release/latest/) incluye LICENSE "
        "con el texto íntegro de Creative Commons Attribution 4.0 International (SHA-256 "
        "7e7170e3cebf88a9f60c7b8421418323c09304da1af4d5e90f4da1dc1c8a2661) y un README que "
        "declara «The FMA is open source». Las equivalencias latinas de Terminologia Anatomica "
        "que contiene FMA no se usan (su licencia es la de TA: PRV-0003)."
    ),
    "attribution_text": (
        "Foundational Model of Anatomy (FMA) 5.1.0, Structural Informatics Group, University of "
        "Washington (creador: Cornelius Rosse; autor principal y curador: Jose Leonardo V. Mejino "
        "Jr.), con licencia CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/)."
    ),
    "modifications": (
        "Extracción de relaciones (python manage.py extract_fma_relations): solo las aserciones "
        "existenciales de las propiedades usadas (por ahora, articulates_with) entre las "
        "estructuras del proyecto; las clases con lado se asignan a la estructura genérica más "
        "cercana por IS-A; las simétricas se guardan una vez y las que quedarían reflexivas se "
        "excluyen (ADR 0036). Resultado en apps/anatomy/data/fma/fma_relations.json, con las "
        "aserciones originales de cada relación."
    ),
    "commercial_use": "YES",
    "share_alike": "NO",
    "redistribution": "YES",
    "material_version": "FMA 5.1.0 (fma.owl; uw-sig/FMA, etiqueta 5.1.0, c6f70808)",
    "retrieved_at": datetime.date(2026, 12, 15),
    "checksum_sha256": "beb3dc47979ad5434ef70fd02af4307f147f2023f7d8c2c57103b995191194c3",
    "legal_review_notes": (
        "Decisión del responsable del proyecto del 15-12-2026: «Usa FMA como fuente de las "
        "relaciones». Licencia verificada de primera mano en el servidor oficial el 15-12-2026."
    ),
    "notes": (
        "Verificado de primera mano el 15-12-2026: LICENSE, README.md, Version.txt (5.1.0), "
        "ChangeLog.txt y archive_metadata.json del directorio de la versión; fma.owl de "
        "208 047 132 bytes. Artículo de referencia: Rosse C, Mejino JLV Jr. J Biomed Inform. "
        "2003;36(6):478-500, DOI 10.1016/j.jbi.2003.11.007."
    ),
}


def create(apps, schema_editor):
    ProvenanceRecord = apps.get_model("assets", "ProvenanceRecord")
    if ProvenanceRecord.objects.filter(source_url=FMA_URL).exists():
        return
    with schema_editor.connection.cursor() as cursor:
        cursor.execute("SELECT nextval(%s)", ["provenance_record_code_seq"])
        (value,) = cursor.fetchone()
    ProvenanceRecord.objects.create(code=f"PRV-{value:04d}", status="EVALUATING", **FMA)


def remove(apps, schema_editor):
    ProvenanceRecord = apps.get_model("assets", "ProvenanceRecord")
    ProvenanceRecord.objects.filter(source_url=FMA_URL, status="EVALUATING").delete()


class Migration(migrations.Migration):
    dependencies = [("assets", "0006_verify_bodyparts3d_and_openstax")]

    operations = [migrations.RunPython(create, remove)]
