from django.db import models
from django.utils.translation import gettext_lazy as _


class MaterialType(models.TextChoices):
    MODEL_3D = "MODEL_3D", _("3D model")
    IMAGE = "IMAGE", _("Image")
    TEXT = "TEXT", _("Text")
    TERMINOLOGY = "TERMINOLOGY", _("Terminology")
    DATASET = "DATASET", _("Dataset")
    OTHER = "OTHER", _("Other")


class TriState(models.TextChoices):
    YES = "YES", _("Yes")
    NO = "NO", _("No")
    UNKNOWN = "UNKNOWN", _("To be verified")


class ProvenanceStatus(models.TextChoices):
    EVALUATING = "EVALUATING", _("Under evaluation")
    APPROVED = "APPROVED", _("Approved")
    REJECTED = "REJECTED", _("Rejected")
    WITHDRAWN = "WITHDRAWN", _("Withdrawn")


class AssetType(models.TextChoices):
    MODEL_3D = "MODEL_3D", _("3D model")
    TEXTURE = "TEXTURE", _("Texture")
    IMAGE = "IMAGE", _("Image")


class AssetStatus(models.TextChoices):
    PROPOSED = "PROPOSED", _("Proposed")
    APPROVED = "APPROVED", _("Approved")
    RETIRED = "RETIRED", _("Retired")


class LevelOfDetail(models.TextChoices):
    HIGH = "HIGH", _("High")
    MEDIUM = "MEDIUM", _("Medium")
    LOW = "LOW", _("Low")


class FileFormat(models.TextChoices):
    GLB = "GLB", "GLB"
    GLTF = "GLTF", "glTF"
    KTX2 = "KTX2", "KTX2"
    PNG = "PNG", "PNG"
    JPEG = "JPEG", "JPEG"
    WEBP = "WEBP", "WebP"


class Laterality(models.TextChoices):
    LEFT = "LEFT", _("Left")
    RIGHT = "RIGHT", _("Right")
    MIDLINE = "MIDLINE", _("Midline (unpaired)")
    NOT_APPLICABLE = "NOT_APPLICABLE", _("Not applicable")


class MappingStatus(models.TextChoices):
    PENDING = "PENDING", _("Pending verification")
    VERIFIED = "VERIFIED", _("Verified")
    REJECTED = "REJECTED", _("Rejected")
