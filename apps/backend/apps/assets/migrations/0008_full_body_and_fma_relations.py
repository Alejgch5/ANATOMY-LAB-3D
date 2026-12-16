"""Modificaciones registradas del cuerpo completo de BodyParts3D y de las relaciones de FMA.

- PRV-0002, BodyParts3D: además del esqueleto, el cuerpo completo (ADR 0037): 2229 mallas en un
  activo único con materiales por grupo y cinco duplicados exactos excluidos.
- PRV-0005, FMA: además de las articulaciones, origen, inserción, uniones, inervación,
  irrigación, ramas, drenaje y continuidad, con sus reglas de correspondencia, y los nervios con
  nombre que se publican como estructuras sin modelo 3D (ADR 0036 y 0037).

Solo se actualizan las fichas cuyas modificaciones siguen siendo las que dejaron las migraciones
anteriores, para no pisar lo que haya registrado una persona.
"""

from django.db import migrations

FMA_URL = "http://sig.biostr.washington.edu/share/downloads/fma/release/latest/fma.owl"

PREVIOUS_BODYPARTS3D = "Esqueleto (tools/asset-pipeline, generate:skeleton): conversión de Wavefront OBJ a GLB con una malla por nodo (FJxxxx); cambio de ejes (giro de -90° alrededor de X) y de unidades (mm a m), sin reflexión; tres niveles de detalle (alto completo; medio y bajo simplificados con meshoptimizer); compresión Draco; materiales propios por tejido; exclusión de FJ2772, duplicado exacto de FJ3201 (hueso hioides)."

BODYPARTS3D = (
    PREVIOUS_BODYPARTS3D
    + " Cuerpo completo (tools/asset-pipeline, generate:body; ADR 0037): las 2229 mallas de la "
    "Release 4.0 que no duplican a otra, en un solo GLB con la misma conversión, tres niveles de "
    "detalle, Draco y materiales propios por grupo anatómico (hueso, músculo, arteria, vena, "
    "nervio, órganos...); se excluyen además FJ2013, FJ2386, FJ2394 y FJ2769, duplicados "
    "geométricos exactos de otro archivo del mismo concepto."
)

PREVIOUS_FMA = "Extracción de relaciones (python manage.py extract_fma_relations): solo las aserciones existenciales de las propiedades usadas (por ahora, articulates_with) entre las estructuras del proyecto; las clases con lado se asignan a la estructura genérica más cercana por IS-A; las simétricas se guardan una vez y las que quedarían reflexivas se excluyen (ADR 0036). Resultado en apps/anatomy/data/fma/fma_relations.json, con las aserciones originales de cada relación."

FMA = (
    "Extracción de relaciones (python manage.py extract_fma_relations): las aserciones "
    "existenciales de articulates_with, has_origin, has_insertion, attaches_to, nerve_supply, "
    "arterial_supply, venous_drainage, tributary_of, branch_of y continuous_distally_with entre "
    "las estructuras del proyecto. Las clases con lado se asignan a la estructura genérica más "
    "cercana por IS-A; para origen, inserción y uniones se sube por «parte de» hasta la "
    "estructura; para irrigación y drenaje, por branch_of hasta el vaso; para la inervación, por "
    "branch_of hasta el nervio con nombre, que se publica como estructura sin modelo 3D. Las "
    "simétricas se guardan una vez; las reflexivas y las que la regla del proyecto no admite se "
    "excluyen (ADR 0036 y 0037). Resultado en apps/anatomy/data/fma/fma_relations.json, con las "
    "aserciones originales y el camino recorrido de cada relación."
)


def update(apps, schema_editor):
    ProvenanceRecord = apps.get_model("assets", "ProvenanceRecord")
    ProvenanceRecord.objects.filter(code="PRV-0002", modifications=PREVIOUS_BODYPARTS3D).update(
        modifications=BODYPARTS3D
    )
    ProvenanceRecord.objects.filter(source_url=FMA_URL, modifications=PREVIOUS_FMA).update(
        modifications=FMA
    )


def revert(apps, schema_editor):
    ProvenanceRecord = apps.get_model("assets", "ProvenanceRecord")
    ProvenanceRecord.objects.filter(code="PRV-0002", modifications=BODYPARTS3D).update(
        modifications=PREVIOUS_BODYPARTS3D
    )
    ProvenanceRecord.objects.filter(source_url=FMA_URL, modifications=FMA).update(
        modifications=PREVIOUS_FMA
    )


class Migration(migrations.Migration):
    dependencies = [("assets", "0007_fma_provenance")]

    operations = [migrations.RunPython(update, revert)]
