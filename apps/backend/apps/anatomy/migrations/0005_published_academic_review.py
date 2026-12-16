"""Estado de la revisión académica en las tablas publicadas (Fase 6, ADR 0032)."""

import django.contrib.postgres.fields
from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("anatomy", "0004_published_index"),
    ]

    operations = [
        migrations.AddField(
            model_name="publishedrelationship",
            name="academic_reviewed_at",
            field=models.DateTimeField(blank=True, null=True, verbose_name="academic review date"),
        ),
        migrations.AddField(
            model_name="publishedrelationship",
            name="academic_status",
            field=models.CharField(
                choices=[
                    ("NOT_APPLICABLE", "Not applicable (fictitious data)"),
                    ("PENDING", "Pending academic review"),
                    ("CHANGES_REQUESTED", "Returned for correction"),
                    ("APPROVED", "Approved by an academic reviewer"),
                ],
                db_index=True,
                default="PENDING",
                max_length=20,
                verbose_name="academic review",
            ),
        ),
        migrations.AddField(
            model_name="publishedrelationship",
            name="prepared_by",
            field=django.contrib.postgres.fields.ArrayField(
                base_field=models.UUIDField(),
                blank=True,
                default=list,
                size=None,
                verbose_name="prepared by",
            ),
        ),
        migrations.AddField(
            model_name="publishedstructure",
            name="academic_reviewed_at",
            field=models.DateTimeField(blank=True, null=True, verbose_name="academic review date"),
        ),
        migrations.AddField(
            model_name="publishedstructure",
            name="academic_status",
            field=models.CharField(
                choices=[
                    ("NOT_APPLICABLE", "Not applicable (fictitious data)"),
                    ("PENDING", "Pending academic review"),
                    ("CHANGES_REQUESTED", "Returned for correction"),
                    ("APPROVED", "Approved by an academic reviewer"),
                ],
                db_index=True,
                default="PENDING",
                max_length=20,
                verbose_name="academic review",
            ),
        ),
        migrations.AddField(
            model_name="publishedstructure",
            name="prepared_by",
            field=django.contrib.postgres.fields.ArrayField(
                base_field=models.UUIDField(),
                blank=True,
                default=list,
                size=None,
                verbose_name="prepared by",
            ),
        ),
    ]
