"""Acción de auditoría de la revisión académica (Fase 6, ADR 0032)."""

from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("core", "0001_initial"),
    ]

    operations = [
        migrations.AlterField(
            model_name="auditlog",
            name="action",
            field=models.CharField(
                choices=[
                    ("CREATE", "Create"),
                    ("UPDATE", "Update"),
                    ("DELETE", "Delete"),
                    ("TRANSITION", "Editorial transition"),
                    ("ROLE_GRANTED", "Role granted"),
                    ("ROLE_REVOKED", "Role revoked"),
                    ("SECURITY", "Security event"),
                    ("ACADEMIC_REVIEW", "Academic review"),
                ],
                max_length=20,
                verbose_name="action",
            ),
        ),
    ]
