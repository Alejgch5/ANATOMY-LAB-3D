from django.apps import AppConfig
from django.utils.translation import gettext_lazy as _


class InstitutionsConfig(AppConfig):
    """Plataforma universitaria (Fase 8): instituciones, membresías, cursos y grupos."""

    default_auto_field = "django.db.models.BigAutoField"
    name = "apps.institutions"
    verbose_name = _("Institutions and courses")
