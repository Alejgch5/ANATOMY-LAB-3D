"""Modelos transversales: base con marcas de tiempo y registro de auditoría."""

from django.conf import settings
from django.core.serializers.json import DjangoJSONEncoder
from django.db import models
from django.utils.translation import gettext_lazy as _


class TimeStampedModel(models.Model):
    """Añade fecha de creación y de última modificación."""

    created_at = models.DateTimeField(_("created at"), auto_now_add=True)
    updated_at = models.DateTimeField(_("updated at"), auto_now=True)

    class Meta:
        abstract = True


class AuditAction(models.TextChoices):
    CREATE = "CREATE", _("Create")
    UPDATE = "UPDATE", _("Update")
    DELETE = "DELETE", _("Delete")
    TRANSITION = "TRANSITION", _("Editorial transition")
    ROLE_GRANTED = "ROLE_GRANTED", _("Role granted")
    ROLE_REVOKED = "ROLE_REVOKED", _("Role revoked")
    SECURITY = "SECURITY", _("Security event")
    ACADEMIC_REVIEW = "ACADEMIC_REVIEW", _("Academic review")


class AuditLog(models.Model):
    """Registro inmutable de quién cambió qué y cuándo (tabla audit_logs).

    No guarda contraseñas ni la IP del usuario: solo los datos necesarios para la
    trazabilidad editorial y de seguridad.
    """

    id = models.BigAutoField(primary_key=True)
    created_at = models.DateTimeField(_("date"), auto_now_add=True, db_index=True)
    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
        verbose_name=_("actor"),
    )
    action = models.CharField(_("action"), max_length=20, choices=AuditAction.choices)
    target_type = models.CharField(_("target type"), max_length=100)
    target_id = models.CharField(_("target id"), max_length=64, blank=True)
    target_repr = models.CharField(_("target"), max_length=255, blank=True)
    changes = models.JSONField(_("changes"), default=dict, blank=True, encoder=DjangoJSONEncoder)

    class Meta:
        db_table = "audit_logs"
        ordering = ["-created_at", "-id"]
        indexes = [models.Index(fields=["target_type", "target_id"], name="audit_logs_target_idx")]
        verbose_name = _("audit log entry")
        verbose_name_plural = _("audit log")

    def __str__(self) -> str:
        return f"{self.get_action_display()} · {self.target_repr or self.target_type}"
