"""Valores iniciales de la revisión académica en lo ya publicado (Fase 6, ADR 0032).

Migración de datos aparte: PostgreSQL no admite crear los índices de la migración de
esquema con actualizaciones pendientes en la misma transacción.
"""

from django.db import migrations


def backfill(apps, schema_editor):
    """Datos ficticios: «no aplicable». El resto queda pendiente (valor por defecto).

    ``prepared_by`` solo se puede saber cuando la copia de trabajo sigue publicada (sin una
    revisión en curso que haya cambiado quién la envió y verificó).
    """
    for model_name, unit_field in (
        ("PublishedStructure", "structure"),
        ("PublishedRelationship", "relationship"),
    ):
        Published = apps.get_model("anatomy", model_name)
        Published.objects.filter(is_fictitious=True).update(academic_status="NOT_APPLICABLE")
        for row in Published.objects.select_related(unit_field).filter(
            **{f"{unit_field}__editorial_status": "PUBLISHED"}
        ):
            unit = getattr(row, unit_field)
            row.prepared_by = [pk for pk in (unit.submitted_by_id, unit.verified_by_id) if pk]
            row.save(update_fields=["prepared_by"])


class Migration(migrations.Migration):
    dependencies = [("anatomy", "0005_published_academic_review")]

    operations = [migrations.RunPython(backfill, migrations.RunPython.noop)]
