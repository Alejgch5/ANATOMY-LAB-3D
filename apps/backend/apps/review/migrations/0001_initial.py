"""Revisión académica: perfiles de revisor e historial de revisiones (ADR 0025 y 0032)."""

import uuid

import django.contrib.postgres.fields
import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models


class Migration(migrations.Migration):
    initial = True

    dependencies = [
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.CreateModel(
            name="ReviewerProfile",
            fields=[
                (
                    "id",
                    models.BigAutoField(
                        auto_created=True,
                        primary_key=True,
                        serialize=False,
                        verbose_name="ID",
                    ),
                ),
                (
                    "created_at",
                    models.DateTimeField(auto_now_add=True, verbose_name="created at"),
                ),
                (
                    "updated_at",
                    models.DateTimeField(auto_now=True, verbose_name="updated at"),
                ),
                (
                    "qualification",
                    models.CharField(max_length=255, verbose_name="qualification"),
                ),
                (
                    "institution",
                    models.CharField(blank=True, max_length=255, verbose_name="institution"),
                ),
                (
                    "specialty",
                    models.CharField(blank=True, max_length=255, verbose_name="specialty"),
                ),
                ("active_since", models.DateField(verbose_name="reviewer since")),
                ("notes", models.TextField(blank=True, verbose_name="notes")),
                (
                    "user",
                    models.OneToOneField(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="reviewer_profile",
                        to=settings.AUTH_USER_MODEL,
                        verbose_name="user",
                    ),
                ),
            ],
            options={
                "verbose_name": "academic reviewer profile",
                "verbose_name_plural": "academic reviewer profiles",
                "db_table": "academic_reviewer_profiles",
            },
        ),
        migrations.CreateModel(
            name="AcademicReview",
            fields=[
                (
                    "id",
                    models.UUIDField(
                        default=uuid.uuid4,
                        editable=False,
                        primary_key=True,
                        serialize=False,
                    ),
                ),
                (
                    "entity_type",
                    models.CharField(
                        choices=[
                            ("STRUCTURE", "Structure"),
                            ("RELATIONSHIP", "Relationship"),
                            ("LESSON", "Lesson"),
                            ("TOUR", "Guided tour"),
                            ("DISSECTION", "Guided dissection"),
                        ],
                        max_length=20,
                        verbose_name="content type",
                    ),
                ),
                ("entity_id", models.UUIDField(verbose_name="content id")),
                (
                    "version",
                    models.PositiveIntegerField(verbose_name="reviewed version"),
                ),
                (
                    "entity_repr",
                    models.CharField(max_length=255, verbose_name="content"),
                ),
                (
                    "decision",
                    models.CharField(
                        choices=[
                            ("APPROVED", "Approve"),
                            ("CHANGES_REQUESTED", "Return for correction"),
                            ("COMMENT", "Observation only (no decision)"),
                        ],
                        max_length=20,
                        verbose_name="decision",
                    ),
                ),
                (
                    "aspects",
                    django.contrib.postgres.fields.ArrayField(
                        base_field=models.CharField(
                            choices=[
                                ("NOMENCLATURE", "Nomenclature"),
                                ("LOCATION", "Location"),
                                ("MORPHOLOGY", "Morphology"),
                                ("RELATIONSHIPS", "Relationships"),
                                ("ORIGIN", "Origin"),
                                ("INSERTION", "Insertion"),
                                ("IRRIGATION", "Blood supply"),
                                ("INNERVATION", "Innervation"),
                                ("FUNCTION", "Function"),
                                ("CLINICAL", "Clinical correlation"),
                                ("DIDACTIC", "Didactic adequacy"),
                                ("MODEL_3D", "3D model and mapping"),
                                ("OTHER", "Other"),
                            ],
                            max_length=20,
                        ),
                        blank=True,
                        default=list,
                        size=None,
                        verbose_name="aspects reviewed",
                    ),
                ),
                (
                    "observations",
                    models.TextField(blank=True, verbose_name="observations"),
                ),
                (
                    "corrections",
                    models.TextField(blank=True, verbose_name="proposed corrections"),
                ),
                (
                    "created_at",
                    models.DateTimeField(auto_now_add=True, verbose_name="reviewed at"),
                ),
                (
                    "reviewer",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.PROTECT,
                        related_name="academic_reviews",
                        to=settings.AUTH_USER_MODEL,
                        verbose_name="reviewer",
                    ),
                ),
            ],
            options={
                "verbose_name": "academic review",
                "verbose_name_plural": "academic reviews",
                "db_table": "academic_reviews",
                "ordering": ["-created_at"],
                "indexes": [
                    models.Index(
                        fields=["entity_type", "entity_id", "-created_at"],
                        name="academic_reviews_entity_idx",
                    )
                ],
                "constraints": [
                    models.CheckConstraint(
                        condition=models.Q(
                            ("decision", "APPROVED"),
                            models.Q(("observations", ""), _negated=True),
                            _connector="OR",
                        ),
                        name="academic_reviews_observations_required",
                    )
                ],
            },
        ),
    ]
