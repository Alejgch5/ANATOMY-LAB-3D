"""Verificación de primera mano de BodyParts3D (13-12-2026) y de OpenStax (14-12-2026).

- PRV-0002, BodyParts3D: licencia, versión, autoría, atribución y modificaciones verificadas en
  la página oficial (lic.html y download.html de dbarchive.biosciencedbc.jp). El responsable del
  proyecto autorizó el 13-12-2026 usar los datos CC BY 4.0 con atribución. Sigue EN EVALUACIÓN:
  la aprobación la registra un administrador del sistema (en la administración o con
  ``import_bodyparts3d_skeleton --approver``).
- PRV-0004, OpenStax Anatomy and Physiology 2e: la licencia vigente es CC BY-NC-SA 4.0 (no
  CC BY 4.0, como se anotó de forma preliminar) y el libro prohíbe su ingesta en modelos de
  lenguaje o en productos de IA generativa sin permiso escrito. No se usa.

Solo se actualizan las fichas que siguen EN EVALUACIÓN con la nota que dejó la migración
anterior, para no pisar lo que haya registrado una persona. Detalle en
docs/licensing/PROVENANCE_REGISTER.md.
"""

import datetime

from django.db import migrations

PHASE_1_NOTE = "Revisión preliminar de la Fase 1. Nada incorporado."
EVALUATION_NOTE = (
    "Evaluación del 9-12-2026: licencia vigente y versión aplicable por verificar en "
    "lic.html. Nada incorporado."
)

BODYPARTS3D = {
    "author": (
        "The Database Center for Life Science (DBCLS), Research Organization of Information "
        "and Systems"
    ),
    "source_url": "https://dbarchive.biosciencedbc.jp/en/bodyparts3d/download.html",
    "license_name": "CC BY",
    "license_version": "4.0",
    "license_url": "https://creativecommons.org/licenses/by/4.0/",
    "restrictions": (
        "Ninguna adicional. La página oficial de la licencia "
        "(https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html, actualizada el "
        "27-02-2025) declara CC BY 4.0. Los README archivados de 2010-2011 declaraban CC BY-SA "
        "2.1 Japón: no se usa ningún archivo antiguo, solo la Release 4.0 descargada de LATEST."
    ),
    "attribution_text": (
        "BodyParts3D, © The Database Center for Life Science licensed under CC Attribution "
        "4.0 International"
    ),
    "modifications": (
        "Esqueleto (tools/asset-pipeline, generate:skeleton): conversión de Wavefront OBJ a GLB "
        "con una malla por nodo (FJxxxx); cambio de ejes (giro de -90° alrededor de X) y de "
        "unidades (mm a m), sin reflexión; tres niveles de detalle (alto completo; medio y bajo "
        "simplificados con meshoptimizer); compresión Draco; materiales propios por tejido; "
        "exclusión de FJ2772, duplicado exacto de FJ3201 (hueso hioides)."
    ),
    "commercial_use": "YES",
    "share_alike": "NO",
    "redistribution": "YES",
    "material_version": "Release 4.0 (19-06-2013), isa_BP3D_4.0_obj_99.zip",
    "retrieved_at": datetime.date(2026, 12, 13),
    "checksum_sha256": "ac7d9ab0b3d75b4c75445f0f39e3782f309bbb321d2191f449773107ae504793",
    "legal_review_notes": (
        "Decisión del responsable del proyecto del 13-12-2026: usar los datos de BodyParts3D "
        "con licencia CC BY 4.0 con atribución, registrando antes de integrar cada activo la "
        "fuente y versión exactas, la autoría, la licencia, la atribución, las modificaciones y "
        "el permiso de redistribución, sin suponer que los archivos antiguos tienen la misma "
        "licencia."
    ),
    "notes": (
        "Verificado de primera mano el 13-12-2026: lic.html, download.html y README_e.html. "
        "Literatura: Mitsuhashi N et al. Nucleic Acids Res. 2008, PMID 18835852. "
        "Archivos y sumas SHA-256 en apps/anatomy/data/bodyparts3d/skeleton_model.json."
    ),
}

OPENSTAX = {
    "author": "OpenStax, Rice University (J. Gordon Betts y otros)",
    "source_url": "https://openstax.org/books/anatomy-and-physiology-2e/pages/1-introduction",
    "license_name": "CC BY-NC-SA",
    "license_version": "4.0",
    "license_url": "https://creativecommons.org/licenses/by-nc-sa/4.0/",
    "restrictions": (
        "Uso no comercial y compartir igual. Además, según el aviso de reutilización del libro, "
        "«may not be used in the training of large language models or otherwise be ingested into "
        "large language models or generative AI offerings without OpenStax's prior written "
        "permission». El uso comercial, incluida la impresión, requiere permiso de OpenStax."
    ),
    "commercial_use": "NO",
    "share_alike": "YES",
    "redistribution": "NO",
    "material_version": "Anatomy and Physiology 2e (20-04-2022)",
    "retrieved_at": datetime.date(2026, 12, 14),
    "notes": (
        "Verificado el 14-12-2026 en los avisos de licencia de openstax.org (pie «© Jun 12, 2026 "
        "OpenStax»). NO USAR: incompatible con el uso comercial y con el trabajo asistido por "
        "IA del proyecto. Se borraron las copias descargadas sin leer el contenido anatómico."
    ),
}


def verify(apps, schema_editor):
    ProvenanceRecord = apps.get_model("assets", "ProvenanceRecord")
    ProvenanceRecord.objects.filter(
        code="PRV-0002", status="EVALUATING", notes=EVALUATION_NOTE
    ).update(**BODYPARTS3D)
    ProvenanceRecord.objects.filter(
        code="PRV-0004", status="EVALUATING", notes=PHASE_1_NOTE
    ).update(**OPENSTAX)


class Migration(migrations.Migration):
    dependencies = [("assets", "0005_anatomicalasset_alt_text_en_and_more")]

    operations = [migrations.RunPython(verify, migrations.RunPython.noop)]
