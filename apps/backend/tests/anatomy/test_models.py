"""Integridad del modelo anatómico: catálogos, restricciones y reglas de dominio."""

import pytest
from django.core.exceptions import ValidationError
from django.db import IntegrityError, transaction

from apps.anatomy.choices import NameLanguage, NameType
from apps.anatomy.models import (
    AnatomicalCitation,
    AnatomicalDiscipline,
    AnatomicalLandmark,
    AnatomicalRegion,
    AnatomicalSystem,
    AnatomicalVariant,
    JointDetail,
    MuscleDetail,
    RelationshipType,
    StructureHierarchy,
    StructureName,
    StructureRelationship,
    creates_cycle,
)
from apps.references.models import BibliographicSource

from .factories import make_relationship, make_source, make_structure

pytestmark = pytest.mark.django_db

MASTER_RELATIONSHIP_TYPES = {
    "INNERVATED_BY", "INNERVATES", "IRRIGATED_BY", "DRAINS_TO", "ORIGINATES_FROM",
    "INSERTS_INTO", "ARTICULATES_WITH", "ATTACHED_TO", "LOCATED_IN", "PASSES_THROUGH",
    "BRANCH_OF", "CONTINUES_AS", "SUPPLIES", "ADJACENT_TO", "SUPERFICIAL_TO", "DEEP_TO",
    "MEDIAL_TO", "LATERAL_TO", "ANTERIOR_TO", "POSTERIOR_TO",
}  # fmt: skip


def assert_integrity_error(callable_) -> None:
    with pytest.raises(IntegrityError), transaction.atomic():
        callable_()


# --- Catálogos ------------------------------------------------------------------------------


def test_catalogs_contain_the_master_document_lists() -> None:
    assert AnatomicalSystem.objects.count() == 15
    assert AnatomicalRegion.objects.count() == 24
    assert AnatomicalDiscipline.objects.count() == 13
    assert set(
        AnatomicalRegion.objects.filter(parent="upper-limb").values_list("code", flat=True)
    ) == {"shoulder", "arm", "elbow", "forearm", "wrist", "hand"}
    # Los nombres latinos no se inventan: quedan vacíos hasta la revisión.
    assert not AnatomicalSystem.objects.exclude(name_la="").exists()


def test_relationship_catalog_covers_the_twenty_master_types() -> None:
    codes = set(RelationshipType.objects.values_list("code", flat=True))
    inverses = set(RelationshipType.objects.values_list("inverse_code", flat=True))

    assert codes | inverses >= MASTER_RELATIONSHIP_TYPES
    assert len(codes) == 16  # 15 canónicos + ANASTOMOSES_WITH
    assert set(
        RelationshipType.objects.filter(is_symmetric=True).values_list("code", flat=True)
    ) == {
        "ARTICULATES_WITH",
        "ADJACENT_TO",
        "ANASTOMOSES_WITH",
    }


def test_regions_cannot_contain_themselves() -> None:
    upper_limb = AnatomicalRegion.objects.get(code="upper-limb")
    upper_limb.parent = AnatomicalRegion.objects.get(code="hand")

    with pytest.raises(ValidationError):
        upper_limb.full_clean()


# --- Nombres y jerarquía ------------------------------------------------------------------


def test_only_one_preferred_name_per_language() -> None:
    structure = make_structure()

    assert_integrity_error(
        lambda: StructureName.objects.create(
            structure=structure, language=NameLanguage.ES, name_type=NameType.PREFERRED, text="Otro"
        )
    )


def test_names_are_unique_per_language_ignoring_case() -> None:
    structure = make_structure("Músculo Único")

    assert_integrity_error(
        lambda: StructureName.objects.create(
            structure=structure,
            language=NameLanguage.ES,
            name_type=NameType.SYNONYM,
            text="[ficticio] músculo único",
        )
    )


def test_hierarchy_rejects_cycles_and_self_links() -> None:
    a, b, c = make_structure(), make_structure(), make_structure()
    StructureHierarchy.objects.create(parent=b, child=a)  # a es parte de b
    StructureHierarchy.objects.create(parent=c, child=b)  # b es parte de c

    assert creates_cycle(a.pk, c.pk)  # c dentro de a cerraría el ciclo
    assert not creates_cycle(c.pk, a.pk)
    with pytest.raises(ValidationError):
        StructureHierarchy(parent=a, child=c).full_clean()
    assert_integrity_error(lambda: StructureHierarchy.objects.create(parent=a, child=a))


# --- Relaciones ------------------------------------------------------------------------------


def test_relationships_cannot_point_to_the_same_structure() -> None:
    muscle = make_structure()

    assert_integrity_error(lambda: make_relationship(muscle, muscle, "ADJACENT_TO", cite=False))


def test_qualifiers_depend_on_the_relationship_type() -> None:
    nerve = make_structure(structure_type="NERVE")
    muscle = make_structure()

    assert_integrity_error(
        lambda: make_relationship(nerve, muscle, "INNERVATES", modality="VENOUS", cite=False)
    )
    with pytest.raises(ValidationError) as excinfo:
        StructureRelationship(
            source=nerve,
            target=muscle,
            relationship_type_id="ADJACENT_TO",
            modality="MOTOR",
        ).full_clean()
    assert "modality" in excinfo.value.message_dict


def test_symmetric_relationships_are_stored_once_in_canonical_order() -> None:
    first, second = sorted(
        [make_structure(structure_type="BONE"), make_structure(structure_type="BONE")],
        key=lambda structure: structure.pk,
    )

    relationship = make_relationship(second, first, "ARTICULATES_WITH", cite=False)

    assert (relationship.source_id, relationship.target_id) == (first.pk, second.pk)
    assert_integrity_error(lambda: make_relationship(first, second, "ARTICULATES_WITH", cite=False))


def test_domain_rules_reject_impossible_relationships() -> None:
    muscle = make_structure()
    artery = make_structure(structure_type="ARTERY")
    nerve = make_structure(structure_type="NERVE")

    with pytest.raises(ValidationError) as excinfo:
        StructureRelationship(
            source=muscle, target=nerve, relationship_type_id="SUPPLIES"
        ).full_clean()
    assert "source" in excinfo.value.message_dict

    with pytest.raises(ValidationError) as excinfo:
        StructureRelationship(
            source=nerve, target=artery, relationship_type_id="BRANCH_OF"
        ).full_clean()
    assert "target" in excinfo.value.message_dict


def test_relationship_landmarks_must_belong_to_their_structure() -> None:
    muscle = make_structure()
    bone = make_structure(structure_type="BONE")
    landmark_of_muscle = AnatomicalLandmark.objects.create(
        structure=muscle, landmark_type="OTHER", name_es="Punto", name_en="Point"
    )

    with pytest.raises(ValidationError) as excinfo:
        StructureRelationship(
            source=muscle,
            target=bone,
            relationship_type_id="ORIGINATES_FROM",
            target_landmark=landmark_of_muscle,
        ).full_clean()
    assert "target_landmark" in excinfo.value.message_dict


def test_duplicate_relationships_are_rejected_even_without_landmarks() -> None:
    nerve = make_structure(structure_type="NERVE")
    muscle = make_structure()
    make_relationship(nerve, muscle, "INNERVATES", modality="MOTOR", cite=False)

    assert_integrity_error(
        lambda: make_relationship(nerve, muscle, "INNERVATES", modality="MOTOR", cite=False)
    )


# --- Detalles, citas y variantes ---------------------------------------------------------


def test_details_must_match_the_structure_type() -> None:
    bone = make_structure(structure_type="BONE")

    with pytest.raises(ValidationError):
        MuscleDetail(structure=bone, action_es="No aplica.").full_clean()


def test_synovial_subtype_only_for_synovial_joints() -> None:
    joint = make_structure(structure_type="JOINT")

    assert_integrity_error(
        lambda: JointDetail.objects.create(
            structure=joint, joint_class="FIBROUS", synovial_subtype="HINGE"
        )
    )


def test_citations_belong_to_exactly_one_unit() -> None:
    source = make_source()
    muscle = make_structure(cite=False)
    nerve = make_structure(structure_type="NERVE", cite=False)
    relationship = make_relationship(nerve, muscle, "INNERVATES", cite=False)

    assert_integrity_error(lambda: AnatomicalCitation.objects.create(source=source))
    assert_integrity_error(
        lambda: AnatomicalCitation.objects.create(
            source=source, structure=muscle, relationship=relationship
        )
    )


def test_citations_of_parts_must_belong_to_the_cited_structure() -> None:
    source = make_source()
    one, other = make_structure(cite=False), make_structure(cite=False)
    variant = AnatomicalVariant.objects.create(
        structure=other, title_es="Variante", description_es="Ficticia."
    )

    with pytest.raises(ValidationError):
        AnatomicalCitation(source=source, structure=one, variant=variant).full_clean()


def test_variant_prevalence_is_a_percentage() -> None:
    structure = make_structure()

    assert_integrity_error(
        lambda: AnatomicalVariant.objects.create(
            structure=structure, title_es="V", description_es="F.", prevalence_percent=120
        )
    )


# --- Fuentes bibliográficas ---------------------------------------------------------------


def test_sources_normalize_identifiers_and_report_verifiability() -> None:
    source = BibliographicSource(
        source_type="JOURNAL_ARTICLE",
        title="[FICTICIO] Artículo",
        doi="https://doi.org/10.1000/ficticio.1",
        isbn="978-0-00-000000-2",
    )
    source.full_clean()

    assert source.doi == "10.1000/ficticio.1"
    assert source.isbn == "9780000000002"
    assert source.is_verifiable
    assert not BibliographicSource(source_type="BOOK", title="Sin identificador").is_verifiable


def test_sources_reject_malformed_identifiers() -> None:
    source = BibliographicSource(
        source_type="JOURNAL_ARTICLE", title="[FICTICIO] Mal", doi="no-es-doi", pmid="12a"
    )

    with pytest.raises(ValidationError) as excinfo:
        source.full_clean()
    assert {"doi", "pmid"} <= set(excinfo.value.message_dict)
