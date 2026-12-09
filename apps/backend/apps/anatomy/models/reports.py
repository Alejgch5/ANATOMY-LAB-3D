"""Reportes de errores en el contenido publicado.

Responde a la sección 17 del documento maestro: «crear mecanismos para reportar errores».
"""

import uuid

from django.conf import settings
from django.core.validators import MaxLengthValidator
from django.db import models
from django.utils.translation import gettext_lazy as _

from apps.core.models import TimeStampedModel

from ..choices import ReportCategory, ReportStatus
from .relationships import StructureRelationship
from .structures import AnatomicalStructure

MAX_REPORT_LENGTH = 2000


class ContentReport(TimeStampedModel):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    reporter = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="content_reports",
        verbose_name=_("reported by"),
    )
    structure = models.ForeignKey(
        AnatomicalStructure,
        null=True,
        blank=True,
        on_delete=models.CASCADE,
        related_name="reports",
        verbose_name=_("structure"),
    )
    relationship = models.ForeignKey(
        StructureRelationship,
        null=True,
        blank=True,
        on_delete=models.CASCADE,
        related_name="reports",
        verbose_name=_("relationship"),
    )
    category = models.CharField(_("category"), max_length=16, choices=ReportCategory.choices)
    message = models.TextField(_("message"), validators=[MaxLengthValidator(MAX_REPORT_LENGTH)])
    status = models.CharField(
        _("status"), max_length=12, choices=ReportStatus.choices, default=ReportStatus.OPEN
    )
    resolution_note = models.TextField(_("resolution note"), blank=True)
    resolved_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
        verbose_name=_("resolved by"),
    )
    resolved_at = models.DateTimeField(_("resolved at"), null=True, blank=True)

    class Meta:
        db_table = "content_reports"
        ordering = ["-created_at"]
        verbose_name = _("content report")
        verbose_name_plural = _("content reports")
        constraints = [
            models.CheckConstraint(
                condition=(
                    models.Q(structure__isnull=False, relationship__isnull=True)
                    | models.Q(structure__isnull=True, relationship__isnull=False)
                ),
                name="content_reports_one_target",
            ),
        ]

    def __str__(self) -> str:
        target = self.structure or self.relationship
        return f"{self.get_category_display()} · {target}"
