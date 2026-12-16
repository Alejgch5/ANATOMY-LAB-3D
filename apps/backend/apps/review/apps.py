from django.apps import AppConfig
from django.utils.translation import gettext_lazy as _


class ReviewConfig(AppConfig):
    """Revisión académica progresiva del contenido publicado (ADR 0025 y 0032)."""

    name = "apps.review"
    label = "review"
    verbose_name = _("Academic review")
    default_auto_field = "django.db.models.BigAutoField"
