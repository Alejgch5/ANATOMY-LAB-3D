"""Procedencia del cuerpo femenino del Human Reference Atlas (ADR 0039).

Decisión del responsable del proyecto del 16-12-2026: «agrega la anatomía femenina con el Human
Reference Atlas». La licencia (CC BY 4.0), la versión (v1.10, del 10-12-2026), la autoría, el
DOI, la cita y el archivo usado (con su suma SHA-256) se verificaron ese día de primera mano en
la ficha de datos enlazados del conjunto y en su ``graph.json``; los componentes con otro origen,
en la ficha de cada órgano de referencia. Queda EN EVALUACIÓN: la aprobación la registra un
administrador del sistema (en la administración o con ``import_hra --approver``).

El código sale de la secuencia de los códigos (PRV-0006 en una base de datos nueva) y la ficha
solo se crea si no existe ya una con la misma fuente. Detalle en
docs/licensing/PROVENANCE_REGISTER.md.
"""

import datetime

from django.db import migrations

HRA_URL = "https://lod.humanatlas.io/ref-organ/united-female/v1.10"

HRA = {
    "material": "Human Reference Atlas: 3D Reference Organ Set for United, Female (v1.10)",
    "material_type": "MODEL_3D",
    "author": (
        "Kristen Browne (ORCID 0000-0003-4066-7531) y Heidi Schlehlein (ORCID "
        "0000-0002-3333-5646), Human Reference Atlas (HuBMAP); financiación: NIH"
    ),
    "source_url": HRA_URL,
    "license_name": "CC BY",
    "license_version": "4.0",
    "license_url": "https://creativecommons.org/licenses/by/4.0/",
    "restrictions": (
        "Ninguna adicional a la atribución. Componentes con otro origen, según la ficha de cada "
        "órgano de referencia (todas CC BY 4.0): el cerebro procede del atlas de referencia del "
        "cerebro humano del Allen Institute (Ding et al. 2016), reflejado y ajustado al Visible "
        "Human, con licencia CC BY 4.0 desde su versión 1.3; la mama es un modelo esculpido "
        "(Heidi Schlehlein) con referencia a atlas de anatomía, no a imágenes de un espécimen. NO "
        "SE USAN: la placenta a término (modelo esculpido que el conjunto coloca fuera del "
        "cuerpo) ni el nódulo linfático (elaborado con datos de ratón)."
    ),
    "attribution_text": (
        '"3D Reference Organ Set for United, Female" v1.10 - Kristen Browne y Heidi Schlehlein, '
        "Human Reference Atlas (HuBMAP, NIH) - https://doi.org/10.48539/HBM637.DWBM.744 - "
        "CC BY 4.0"
    ),
    "modifications": (
        "Selección de mallas (sin la placenta, el nódulo linfático de ratón ni los puntos y "
        "superficies de referencia del registro espacial); una malla por nodo del HRA, con su "
        "nombre, en coordenadas del mundo; sin colores por vértice, texturas ni tangentes; "
        "normales por vértice, materiales por grupo anatómico, tres niveles de detalle "
        "simplificados con meshoptimizer y compresión Draco (tools/asset-pipeline, "
        "generate:hra). Correspondencia con FMA 5.1.0 por el crosswalk del conjunto, Uberon y "
        "seis correcciones documentadas (curate_hra, ADR 0039)."
    ),
    "commercial_use": "YES",
    "share_alike": "NO",
    "redistribution": "YES",
    "material_version": "v1.10 (10-12-2026): 3d-vh-f-united.glb",
    "retrieved_at": datetime.date(2026, 12, 16),
    "checksum_sha256": "95f0c3d2f918582608692ca1139e8bdb18c147a16470e9ee9af8b276bd77c422",
    "legal_review_notes": (
        "Decisión del responsable del proyecto del 16-12-2026: «agrega la anatomía femenina con "
        "el Human Reference Atlas». Licencia CC BY 4.0 verificada de primera mano el 16-12-2026 "
        "en la ficha JSON-LD de la versión y en graph.json (license: "
        "https://creativecommons.org/licenses/by/4.0/)."
    ),
    "notes": (
        "Verificado el 16-12-2026: DOI 10.48539/HBM637.DWBM.744; publicado por HuBMAP el "
        "10-12-2026 con hra-do-processor 0.10.0; basado en el Visible Human Dataset (NLM). "
        "Cita: Browne K, Schlehlein H. 3D Reference Organ Set for Female, v1.10. 2026. "
        "Archivos del CDN del HRA: 3d-vh-f-united.glb (374 505 632 bytes), crosswalk.csv "
        "(SHA-256 2a367d3a…) y graph.json (SHA-256 5fad5307…). La correspondencia usa además la "
        "copia de Uberon v20261105 del HRA (CC BY 4.0; graph.nt, SHA-256 b141d1d5…)."
    ),
}


def create(apps, schema_editor):
    ProvenanceRecord = apps.get_model("assets", "ProvenanceRecord")
    if ProvenanceRecord.objects.filter(source_url=HRA_URL).exists():
        return
    with schema_editor.connection.cursor() as cursor:
        cursor.execute("SELECT nextval(%s)", ["provenance_record_code_seq"])
        (value,) = cursor.fetchone()
    ProvenanceRecord.objects.create(code=f"PRV-{value:04d}", status="EVALUATING", **HRA)


def remove(apps, schema_editor):
    ProvenanceRecord = apps.get_model("assets", "ProvenanceRecord")
    ProvenanceRecord.objects.filter(source_url=HRA_URL, status="EVALUATING").delete()


class Migration(migrations.Migration):
    dependencies = [("assets", "0009_z_anatomy_verification")]

    operations = [migrations.RunPython(create, remove)]
