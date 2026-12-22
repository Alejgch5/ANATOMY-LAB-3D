from django.db import models
from django.utils.translation import gettext_lazy as _


class ReviewDecision(models.TextChoices):
    APPROVED = "APPROVED", _("Approve")
    CHANGES_REQUESTED = "CHANGES_REQUESTED", _("Return for correction")
    COMMENT = "COMMENT", _("Observation only (no decision)")


class ReviewAspect(models.TextChoices):
    """Aspectos revisados (decisión del responsable del proyecto del 13-12-2026)."""

    NOMENCLATURE = "NOMENCLATURE", _("Nomenclature")
    LOCATION = "LOCATION", _("Location")
    MORPHOLOGY = "MORPHOLOGY", _("Morphology")
    RELATIONSHIPS = "RELATIONSHIPS", _("Relationships")
    ORIGIN = "ORIGIN", _("Origin")
    INSERTION = "INSERTION", _("Insertion")
    IRRIGATION = "IRRIGATION", _("Blood supply")
    INNERVATION = "INNERVATION", _("Innervation")
    FUNCTION = "FUNCTION", _("Function")
    CLINICAL = "CLINICAL", _("Clinical correlation")
    DIDACTIC = "DIDACTIC", _("Didactic adequacy")
    MODEL_3D = "MODEL_3D", _("3D model and mapping")
    OTHER = "OTHER", _("Other")
