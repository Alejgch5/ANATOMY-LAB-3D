"""Enumeraciones del modelo anatómico.

Son códigos estables que usan la base de datos, la API y los clientes; la interfaz
traduce las etiquetas. Las ampliaciones respecto al documento maestro están
justificadas en docs/ANATOMY_DATA_MODEL.md.
"""

from django.db import models
from django.utils.translation import gettext_lazy as _


class StructureType(models.TextChoices):
    # Tipos del documento maestro (sección 7.2).
    MUSCLE = "MUSCLE", _("Muscle")
    NERVE = "NERVE", _("Nerve")
    BONE = "BONE", _("Bone")
    JOINT = "JOINT", _("Joint")
    ARTERY = "ARTERY", _("Artery")
    VEIN = "VEIN", _("Vein")
    ORGAN = "ORGAN", _("Organ")
    LIGAMENT = "LIGAMENT", _("Ligament")
    CARTILAGE = "CARTILAGE", _("Cartilage")
    TENDON = "TENDON", _("Tendon")
    FASCIA = "FASCIA", _("Fascia")
    GLAND = "GLAND", _("Gland")
    LYMPH_NODE = "LYMPH_NODE", _("Lymph node")
    VESSEL = "VESSEL", _("Vessel")
    TISSUE = "TISSUE", _("Tissue")
    # Ampliaciones justificadas («otros tipos anatómicos justificados»).
    PLEXUS = "PLEXUS", _("Nerve plexus")
    GANGLION = "GANGLION", _("Ganglion")
    NUCLEUS = "NUCLEUS", _("Nucleus")
    TRACT = "TRACT", _("Tract")
    MEMBRANE = "MEMBRANE", _("Membrane")
    SPACE = "SPACE", _("Space or cavity")
    COMPARTMENT = "COMPARTMENT", _("Compartment")


class AnatomicalLayer(models.TextChoices):
    """Las 13 capas del visor (sección 8.3)."""

    SKIN = "SKIN", _("Skin")
    SUBCUTANEOUS_TISSUE = "SUBCUTANEOUS_TISSUE", _("Subcutaneous tissue")
    FASCIA = "FASCIA", _("Fascia")
    MUSCLES = "MUSCLES", _("Muscles")
    TENDONS = "TENDONS", _("Tendons")
    LIGAMENTS = "LIGAMENTS", _("Ligaments")
    BONES = "BONES", _("Bones")
    JOINTS = "JOINTS", _("Joints")
    NERVES = "NERVES", _("Nerves")
    ARTERIES = "ARTERIES", _("Arteries")
    VEINS = "VEINS", _("Veins")
    ORGANS = "ORGANS", _("Organs")
    LYMPHATIC = "LYMPHATIC", _("Lymphatic structures")


class PrecisionLevel(models.IntegerChoices):
    """Nivel de detalle (propuesta provisional: el documento maestro no lo define)."""

    MAIN = 1, _("Main structure")
    PART = 2, _("Part of a structure")
    DETAIL = 3, _("Fine detail")


class NameLanguage(models.TextChoices):
    ES = "es", _("Spanish")
    EN = "en", _("English")
    LA = "la", _("Latin")


class NameType(models.TextChoices):
    PREFERRED = "PREFERRED", _("Preferred name")
    SYNONYM = "SYNONYM", _("Synonym")
    EPONYM = "EPONYM", _("Eponym")
    ABBREVIATION = "ABBREVIATION", _("Abbreviation")
    OBSOLETE = "OBSOLETE", _("Obsolete term")


class ExternalIdSystem(models.TextChoices):
    TA2 = "TA2", _("Terminologia Anatomica, 2nd edition")
    TA98 = "TA98", _("Terminologia Anatomica (1998)")
    FMA = "FMA", _("Foundational Model of Anatomy")
    OTHER = "OTHER", _("Other")


class HierarchyType(models.TextChoices):
    PART_OF = "PART_OF", _("Part of")
    IS_A = "IS_A", _("Type of")


class RelationshipCategory(models.TextChoices):
    FUNCTIONAL = "FUNCTIONAL", _("Functional")
    STRUCTURAL = "STRUCTURAL", _("Structural")
    TOPOGRAPHIC = "TOPOGRAPHIC", _("Topographic")


class RelationshipModality(models.TextChoices):
    """Calificador de INNERVATES (fibras) y DRAINS_TO (tipo de drenaje)."""

    MOTOR = "MOTOR", _("Motor")
    SENSORY = "SENSORY", _("Sensory")
    SYMPATHETIC = "SYMPATHETIC", _("Sympathetic")
    PARASYMPATHETIC = "PARASYMPATHETIC", _("Parasympathetic")
    VENOUS = "VENOUS", _("Venous")
    LYMPHATIC = "LYMPHATIC", _("Lymphatic")


class LandmarkType(models.TextChoices):
    FACE = "FACE", _("Face (surface)")
    BORDER = "BORDER", _("Border")
    ANGLE = "ANGLE", _("Angle")
    HEAD = "HEAD", _("Head")
    NECK = "NECK", _("Neck")
    PROCESS = "PROCESS", _("Process")
    TUBEROSITY = "TUBEROSITY", _("Tuberosity")
    TUBERCLE = "TUBERCLE", _("Tubercle")
    CONDYLE = "CONDYLE", _("Condyle")
    EPICONDYLE = "EPICONDYLE", _("Epicondyle")
    CREST = "CREST", _("Crest")
    LINE = "LINE", _("Line")
    SPINE = "SPINE", _("Spine")
    FOSSA = "FOSSA", _("Fossa")
    NOTCH = "NOTCH", _("Notch")
    GROOVE = "GROOVE", _("Groove")
    FORAMEN = "FORAMEN", _("Foramen")
    CANAL = "CANAL", _("Canal")
    FACET = "FACET", _("Facet")
    ARTICULAR_SURFACE = "ARTICULAR_SURFACE", _("Articular surface")
    SURFACE_LANDMARK = "SURFACE_LANDMARK", _("Surface landmark")
    OTHER = "OTHER", _("Other")


class BoneShape(models.TextChoices):
    LONG = "LONG", _("Long")
    SHORT = "SHORT", _("Short")
    FLAT = "FLAT", _("Flat")
    IRREGULAR = "IRREGULAR", _("Irregular")
    SESAMOID = "SESAMOID", _("Sesamoid")
    PNEUMATIC = "PNEUMATIC", _("Pneumatic")


class NerveFiberType(models.TextChoices):
    MOTOR = "MOTOR", _("Motor")
    SENSORY = "SENSORY", _("Sensory")
    MIXED = "MIXED", _("Mixed")
    AUTONOMIC = "AUTONOMIC", _("Autonomic")


class JointClass(models.TextChoices):
    FIBROUS = "FIBROUS", _("Fibrous")
    CARTILAGINOUS = "CARTILAGINOUS", _("Cartilaginous")
    SYNOVIAL = "SYNOVIAL", _("Synovial")


class SynovialJointSubtype(models.TextChoices):
    PLANE = "PLANE", _("Plane")
    HINGE = "HINGE", _("Hinge")
    PIVOT = "PIVOT", _("Pivot")
    BICONDYLAR = "BICONDYLAR", _("Bicondylar")
    ELLIPSOID = "ELLIPSOID", _("Ellipsoid")
    SADDLE = "SADDLE", _("Saddle")
    SPHEROIDAL = "SPHEROIDAL", _("Spheroidal (ball and socket)")


class LigamentType(models.TextChoices):
    CAPSULAR = "CAPSULAR", _("Capsular")
    EXTRACAPSULAR = "EXTRACAPSULAR", _("Extracapsular")
    INTRACAPSULAR = "INTRACAPSULAR", _("Intracapsular")
    VISCERAL = "VISCERAL", _("Visceral")


class ReportCategory(models.TextChoices):
    TERMINOLOGY = "TERMINOLOGY", _("Terminology")
    CONTENT = "CONTENT", _("Anatomical content")
    RELATIONSHIP = "RELATIONSHIP", _("Relationship")
    REFERENCE = "REFERENCE", _("Reference")
    MODEL_3D = "MODEL_3D", _("3D model")
    OTHER = "OTHER", _("Other")


class ReportStatus(models.TextChoices):
    OPEN = "OPEN", _("Open")
    IN_REVIEW = "IN_REVIEW", _("In review")
    RESOLVED = "RESOLVED", _("Resolved")
    REJECTED = "REJECTED", _("Rejected")


class EntityType(models.TextChoices):
    """Unidades editoriales con versiones (content_versions)."""

    STRUCTURE = "STRUCTURE", _("Structure")
    RELATIONSHIP = "RELATIONSHIP", _("Relationship")


class VersionedEntityType(models.TextChoices):
    """Unidades con versiones en content_versions: las anatómicas y las actividades de la
    Fase 5. ``EntityType`` sigue siendo lo que admite el reporte de errores."""

    STRUCTURE = "STRUCTURE", _("Structure")
    RELATIONSHIP = "RELATIONSHIP", _("Relationship")
    LESSON = "LESSON", _("Lesson")
    TOUR = "TOUR", _("Guided tour")
    DISSECTION = "DISSECTION", _("Guided dissection")
    CASE = "CASE", _("Clinical case")


class VersionAction(models.TextChoices):
    PUBLISHED = "PUBLISHED", _("Published")
    DEPRECATED = "DEPRECATED", _("Deprecated")


class RelationDirection(models.TextChoices):
    """Sentido de una relación vista desde la estructura consultada (API)."""

    OUTGOING = "outgoing", _("Outgoing")
    INCOMING = "incoming", _("Incoming")
    SYMMETRIC = "symmetric", _("Symmetric")


class DetailKind(models.TextChoices):
    MUSCLE = "muscle", _("Muscle")
    NERVE = "nerve", _("Nerve")
    BONE = "bone", _("Bone")
    JOINT = "joint", _("Joint")
    VESSEL = "vessel", _("Vessel")
    ORGAN = "organ", _("Organ")
    LIGAMENT = "ligament", _("Ligament")
