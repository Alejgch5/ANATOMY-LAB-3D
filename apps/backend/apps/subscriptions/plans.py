"""Catálogo de planes y funciones (sección 13 del documento maestro; ADR 0048).

Es la única lista de funciones: la API la publica y los permisos la consultan. Los nombres para
mostrar los pone cada cliente (la web y la app traducen los códigos). Ningún plan tiene precio:
el documento maestro pide no fijarlos hasta analizar los costes y validar el mercado.
"""

from django.db import models
from django.utils.translation import gettext_lazy as _

from .choices import Plan


class Feature(models.TextChoices):
    # FREE: lo fundamental nunca se bloquea.
    FUNDAMENTAL_CONTENT = "FUNDAMENTAL_CONTENT", _("Fundamental anatomical content")
    BASIC_3D = "BASIC_3D", _("Basic 3D exploration")
    CARDS = "CARDS", _("Anatomical cards")
    SEARCH = "SEARCH", _("Search")
    QUIZZES = "QUIZZES", _("Quizzes")
    BASIC_PROGRESS = "BASIC_PROGRESS", _("Basic progress")
    # PLUS
    ADVANCED_DISSECTION = "ADVANCED_DISSECTION", _("Advanced dissection")
    ADVANCED_TOOLS = "ADVANCED_TOOLS", _("Advanced tools")
    COMPLEMENTARY_CONTENT = "COMPLEMENTARY_CONTENT", _("Complementary content")
    EXTENDED_CLINICAL_CASES = "EXTENDED_CLINICAL_CASES", _("Extended clinical cases")
    EXTENDED_TUTOR = "EXTENDED_TUTOR", _("Extended educational tutor")
    EXTENDED_OFFLINE = "EXTENDED_OFFLINE", _("Extended offline downloads")
    ADVANCED_STATISTICS = "ADVANCED_STATISTICS", _("Advanced statistics")
    # INSTITUTION
    TEACHER_PANEL = "TEACHER_PANEL", _("Teacher panel")
    COURSES = "COURSES", _("Courses")
    GROUPS = "GROUPS", _("Groups")
    INSTITUTIONAL_ASSESSMENTS = "INSTITUTIONAL_ASSESSMENTS", _("Institutional assessments")
    REPORTS = "REPORTS", _("Reports")
    USER_ADMINISTRATION = "USER_ADMINISTRATION", _("User administration")
    ACADEMIC_TOOLS = "ACADEMIC_TOOLS", _("Academic tools")


PLAN_FEATURES: dict[str, tuple[str, ...]] = {
    Plan.FREE: (
        Feature.FUNDAMENTAL_CONTENT,
        Feature.BASIC_3D,
        Feature.CARDS,
        Feature.SEARCH,
        Feature.QUIZZES,
        Feature.BASIC_PROGRESS,
    ),
    Plan.PLUS: (
        Feature.ADVANCED_DISSECTION,
        Feature.ADVANCED_TOOLS,
        Feature.COMPLEMENTARY_CONTENT,
        Feature.EXTENDED_CLINICAL_CASES,
        Feature.EXTENDED_TUTOR,
        Feature.EXTENDED_OFFLINE,
        Feature.ADVANCED_STATISTICS,
    ),
    Plan.INSTITUTION: (
        Feature.TEACHER_PANEL,
        Feature.COURSES,
        Feature.GROUPS,
        Feature.INSTITUTIONAL_ASSESSMENTS,
        Feature.REPORTS,
        Feature.USER_ADMINISTRATION,
        Feature.ACADEMIC_TOOLS,
    ),
}

# Funciones que aún no existen: se anuncian como «próximamente» y no bloquean nada. Necesitan
# una definición del producto (y el tutor, un proveedor de IA por decidir).
COMING_SOON: frozenset[str] = frozenset(
    {
        Feature.ADVANCED_DISSECTION,
        Feature.ADVANCED_TOOLS,
        Feature.EXTENDED_TUTOR,
        Feature.EXTENDED_OFFLINE,
    }
)

FREE_FEATURES: frozenset[str] = frozenset(PLAN_FEATURES[Plan.FREE])
PLUS_FEATURES: frozenset[str] = frozenset(PLAN_FEATURES[Plan.PLUS])
INSTITUTION_FEATURES: frozenset[str] = frozenset(PLAN_FEATURES[Plan.INSTITUTION])

# Planes que se contratan individualmente (Institution va por contrato: ADR 0050).
SELF_SERVICE_PLANS: frozenset[str] = frozenset({Plan.PLUS})
