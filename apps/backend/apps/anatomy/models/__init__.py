"""Modelos del módulo anatómico (ver docs/ANATOMY_DATA_MODEL.md)."""

from .catalogs import AnatomicalDiscipline, AnatomicalRegion, AnatomicalSystem, RelationshipType
from .citations import AnatomicalCitation
from .details import (
    DETAIL_MODELS,
    BoneDetail,
    JointDetail,
    LigamentDetail,
    MuscleDetail,
    NerveDetail,
    OrganDetail,
    StructureDetail,
    VesselDetail,
)
from .parts import AnatomicalLandmark, AnatomicalVariant
from .publication import (
    ContentVersion,
    PublishedHierarchyEdge,
    PublishedRelationship,
    PublishedStructure,
    PublishedTerm,
    PublishedVariant,
)
from .relationships import StructureRelationship
from .reports import ContentReport
from .structures import (
    AnatomicalStructure,
    StructureExternalId,
    StructureHierarchy,
    StructureName,
    StructureRegion,
    StructureSystem,
    creates_cycle,
    next_structure_code,
)

__all__ = [
    "DETAIL_MODELS",
    "AnatomicalCitation",
    "AnatomicalDiscipline",
    "AnatomicalLandmark",
    "AnatomicalRegion",
    "AnatomicalStructure",
    "AnatomicalSystem",
    "AnatomicalVariant",
    "BoneDetail",
    "ContentReport",
    "ContentVersion",
    "JointDetail",
    "LigamentDetail",
    "MuscleDetail",
    "NerveDetail",
    "OrganDetail",
    "PublishedHierarchyEdge",
    "PublishedRelationship",
    "PublishedStructure",
    "PublishedTerm",
    "PublishedVariant",
    "RelationshipType",
    "StructureDetail",
    "StructureExternalId",
    "StructureHierarchy",
    "StructureName",
    "StructureRegion",
    "StructureRelationship",
    "StructureSystem",
    "VesselDetail",
    "creates_cycle",
    "next_structure_code",
]
