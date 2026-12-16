from django.apps import AppConfig
from django.utils.translation import gettext_lazy as _


class LearningConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "apps.learning"
    label = "learning"
    verbose_name = _("Learning")

    def ready(self) -> None:
        # Registra lecciones, recorridos y disecciones en el flujo editorial común.
        from . import editorial  # noqa: F401
