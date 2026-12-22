"""Verificación de Z-Anatomy (PRV-0001) del 15-12-2026 y su incorporación para uso académico.

Decisión del responsable del proyecto del 15-12-2026 (ADR 0038): «agrégala igual no vamos hacer
distribucion comercial ahora es meramente academico lo que necesito es ya la anatomia». La ficha
pasa a registrar la revisión usada, su licencia según el documento de referencia de Z-Anatomy
(Z-LICENSE), lo excluido, la atribución y las modificaciones. Sigue «en evaluación»: la aprueba un
administrador del sistema (import_z_anatomy --approver o la administración).

Solo se actualiza si la ficha sigue como la dejó la evaluación del 9-12-2026, para no pisar lo
que haya registrado una persona.
"""

import datetime

from django.db import migrations

PREVIOUS_NOTES = (
    "Evaluación del 9-12-2026 sobre el README y License.txt oficiales. Falta elegir los "
    "archivos (sin los componentes excluidos) y la revisión legal. Nada incorporado."
)

COMMIT = "9a4ec0a5c449c1594404eb8cf37634cb29e43379"

VERIFIED = {
    "author": (
        "Z-Anatomy: Gauthier Kervyn (diseño, 3D y anatomía) sobre el modelo original BodyParts3D "
        "(Kousaku Okubo); complemento de Blender de Marcin Zielinski y otros; traducción española "
        "de las estructuras de Carlos Torres Villar"
    ),
    "license_name": "CC BY-SA",
    "license_version": "4.0",
    "license_url": "https://creativecommons.org/licenses/by-sa/4.0/",
    "restrictions": (
        "Según Z-LICENSE, el documento de referencia al que remite License.txt (consultado el "
        "15-12-2026): lo publicado antes de 2027 es CC BY-SA 4.0 y lo publicado desde 2027, CC "
        "BY-NC-SA 4.0 (sin uso comercial); solo se usa la revisión "
        f"{COMMIT} (14-12-2026). Según su preguntas frecuentes, integrar el modelo en una "
        "aplicación obliga a compartir el modelo modificado y el código de la aplicación. "
        "EXCLUIDOS: «Anatomy of the Inner Ear» (University of Dundee, CC BY-NC-SA 4.0) y "
        "«Kidney» (Lissie Cowley, CC BY-NC 4.0), no comerciales, y todo el sistema nervioso "
        "central, porque no se puede separar lo que procede de «Brainder» y «White matter» "
        "(University of Washington, sin licencia declarada). «Cranial Nerves and Foramina» "
        "(University of Dundee, CAHID) es CC BY 4.0. No se usan las definiciones (Wikipedia)."
    ),
    "attribution_text": (
        'Exigida por Z-LICENSE: "Z-Anatomy" - CC-BY-SA 4.0; "BodyParts3D" - The Database '
        'Center for Life Science - CC-BY 4.0; y, por los nervios craneales, "Cranial Nerves and '
        'Foramina" - University of Dundee, CAHID - CC-BY 4.0.'
    ),
    "modifications": (
        "Cuerpo de Z-Anatomy (tools/asset-pipeline/blender/export_z_anatomy.py con Blender 4.0.2 "
        "y generate:zanatomy; ADR 0038): exportación de la geometría evaluada de cada objeto de "
        "Startup.blend (Blender 3.5), con las curvas de nervios y vasos convertidas en tubos con "
        "su grosor; selección de los sistemas anatómicos sin etiquetas, regiones, áreas de "
        "inserción, referencias, sistema nervioso central ni componentes no comerciales o sin "
        "licencia; conversión a GLB con una malla por objeto; cambio de ejes (giro de -90° "
        "alrededor de X), sin reflexión ni cambio de escala; normales por vértice; tres niveles "
        "de detalle simplificados con meshoptimizer; compresión Draco; materiales propios por "
        "tejido. Los modelos adaptados se distribuyen con CC BY-SA 4.0."
    ),
    "commercial_use": "YES",
    "share_alike": "YES",
    "redistribution": "YES",
    "material_version": f"Commit {COMMIT[:12]} (14-12-2026); Startup.blend del 2-5-2023",
    "retrieved_at": datetime.date(2026, 12, 15),
    "checksum_sha256": "e029688545627bd0214b269e1063143abb580aad72b2c2445d6d8a9a0d9da736",
    "legal_review_notes": (
        "Decisión del responsable del 15-12-2026 (ADR 0038): uso académico, sin distribución "
        "comercial. Antes de distribuir la aplicación con estos modelos, publicar los modelos "
        "adaptados con CC BY-SA 4.0 y, según Z-LICENSE, el código de la aplicación; antes de "
        "cualquier uso comercial, revisión legal o retirar los modelos; sin medidas tecnológicas "
        "(DRM) sobre ellos."
    ),
    "notes": (
        "Verificación del 15-12-2026 en el repositorio oficial (commit "
        f"{COMMIT}) y en Z-LICENSE; detalle y citas en docs/licensing/PROVENANCE_REGISTER.md. "
        "Incorporado como «Cuerpo humano (Z-Anatomy)» (ADR 0038)."
    ),
}


def verify(apps, schema_editor):
    ProvenanceRecord = apps.get_model("assets", "ProvenanceRecord")
    ProvenanceRecord.objects.filter(code="PRV-0001", notes=PREVIOUS_NOTES).update(**VERIFIED)


class Migration(migrations.Migration):
    dependencies = [("assets", "0008_full_body_and_fma_relations")]

    operations = [migrations.RunPython(verify, migrations.RunPython.noop)]
