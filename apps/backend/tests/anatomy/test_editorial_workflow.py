"""Flujo editorial: estados, permisos, cuatro ojos, versiones y proyección publicada."""

import re

import pytest
from django.test import override_settings

from apps.anatomy.choices import EntityType, NameLanguage, NameType, VersionAction
from apps.anatomy.models import (
    AnatomicalLandmark,
    AnatomicalVariant,
    ContentVersion,
    MuscleDetail,
    PublishedHierarchyEdge,
    PublishedRelationship,
    PublishedStructure,
    PublishedVariant,
    StructureHierarchy,
)
from apps.anatomy.services.editorial import EditorialError, apply_transition, available_actions
from apps.core.editorial import EditorialAction as A
from apps.core.editorial import EditorialStatus as S
from apps.core.models import AuditAction, AuditLog

from .factories import make_relationship, make_source, make_structure, publish

pytestmark = pytest.mark.django_db


def messages(excinfo: pytest.ExceptionInfo[EditorialError]) -> str:
    return " | ".join(excinfo.value.messages)


def test_new_structure_is_a_draft_with_a_readable_code() -> None:
    structure = make_structure()

    assert re.fullmatch(r"AL-\d{6}", structure.code)
    assert structure.editorial_status == S.DRAFT
    assert structure.layer == "MUSCLES"  # capa por defecto según el tipo
    assert not structure.is_live
    assert structure.version == 0
    assert make_structure().code > structure.code


def test_submission_requires_names_system_description_and_citation(editor) -> None:
    structure = make_structure(names=False, system=None, description=False, cite=False)

    with pytest.raises(EditorialError) as excinfo:
        apply_transition(structure, A.SUBMIT, editor)

    assert len(excinfo.value.messages) == 5
    structure.refresh_from_db()
    assert structure.editorial_status == S.DRAFT


def test_full_workflow_publishes_a_version_and_the_read_model(editor, reviewer) -> None:
    structure = make_structure("Músculo A")

    structure = publish(structure, editor, reviewer)

    assert structure.editorial_status == S.PUBLISHED
    assert structure.version == 1
    assert structure.is_live
    assert structure.submitted_by == editor
    assert structure.verified_by == reviewer
    published = PublishedStructure.objects.get(structure=structure)
    assert published.name_es == "[FICTICIO] Músculo A"
    assert published.system_codes == ["muscular"]
    assert "musculo a" in published.search_text  # sin tildes ni mayúsculas
    version = ContentVersion.objects.get(entity_id=structure.pk)
    assert version.entity_type == EntityType.STRUCTURE
    assert version.action == VersionAction.PUBLISHED
    assert version.snapshot["names"]["es"]["preferred"] == "[FICTICIO] Músculo A"
    transitions = AuditLog.objects.filter(
        action=AuditAction.TRANSITION, target_id=str(structure.pk)
    )
    assert list(transitions.order_by("id").values_list("changes__action", flat=True)) == [
        A.SUBMIT,
        A.VERIFY,
        A.PUBLISH,
    ]


def test_the_reviewer_must_be_a_different_person(editor) -> None:
    structure = apply_transition(make_structure(), A.SUBMIT, editor)

    with pytest.raises(EditorialError) as excinfo:
        apply_transition(structure, A.VERIFY, editor)

    assert "persona distinta" in messages(excinfo)
    assert A.VERIFY not in available_actions(structure, editor)
    assert A.WITHDRAW in available_actions(structure, editor)


def test_only_editors_can_change_the_editorial_status(student) -> None:
    structure = make_structure()

    with pytest.raises(EditorialError):
        apply_transition(structure, A.SUBMIT, student)
    assert available_actions(structure, student) == []


def test_reviewer_actions_and_note_requirement(editor, reviewer) -> None:
    structure = apply_transition(make_structure(), A.SUBMIT, editor)
    assert set(available_actions(structure, reviewer)) >= {A.VERIFY, A.REQUEST_CHANGES}

    with pytest.raises(EditorialError) as excinfo:
        apply_transition(structure, A.REQUEST_CHANGES, reviewer)
    assert "Explica el motivo" in messages(excinfo)

    structure = apply_transition(structure, A.REQUEST_CHANGES, reviewer, note="Revisar la fuente.")
    assert structure.editorial_status == S.DRAFT
    log = AuditLog.objects.filter(target_id=str(structure.pk)).first()
    assert log.changes["note"] == "Revisar la fuente."


def test_withdrawing_a_verified_unit_clears_the_verification(editor, reviewer) -> None:
    structure = apply_transition(make_structure(), A.SUBMIT, editor)
    structure = apply_transition(structure, A.VERIFY, reviewer)

    structure = apply_transition(structure, A.WITHDRAW, editor)

    assert structure.editorial_status == S.DRAFT
    assert structure.verified_by is None


def test_revision_keeps_the_published_version_until_republished(editor, reviewer) -> None:
    structure = publish(make_structure("Músculo B"), editor, reviewer)

    structure = apply_transition(structure, A.REVISE, editor)
    assert structure.editorial_status == S.DRAFT
    assert structure.is_live  # los estudiantes siguen viendo la versión publicada
    name = structure.names.get(language=NameLanguage.ES, name_type=NameType.PREFERRED)
    name.text = "[FICTICIO] Músculo B corregido"
    name.save()

    assert PublishedStructure.objects.get(structure=structure).name_es == "[FICTICIO] Músculo B"

    structure = publish(structure, editor, reviewer)
    published = PublishedStructure.objects.get(structure=structure)
    assert published.name_es == "[FICTICIO] Músculo B corregido"
    assert published.version == structure.version == 2
    assert ContentVersion.objects.filter(entity_id=structure.pk).count() == 2


def test_deprecation_needs_a_reason_and_removes_the_published_version(editor, reviewer) -> None:
    structure = publish(make_structure(), editor, reviewer)

    with pytest.raises(EditorialError):
        apply_transition(structure, A.DEPRECATE, editor)

    structure = apply_transition(structure, A.DEPRECATE, editor, note="Duplicada.")
    assert structure.editorial_status == S.DEPRECATED
    assert not structure.is_live
    assert structure.deprecated_reason == "Duplicada."
    assert not PublishedStructure.objects.filter(structure=structure).exists()
    retired = ContentVersion.objects.get(entity_id=structure.pk, action=VersionAction.DEPRECATED)
    assert retired.snapshot["code"] == structure.code

    structure = apply_transition(structure, A.REACTIVATE, editor)
    assert structure.editorial_status == S.DRAFT
    assert not structure.is_live


def test_content_that_was_never_published_cannot_be_deprecated(editor) -> None:
    structure = make_structure()

    assert A.DEPRECATE not in available_actions(structure, editor)
    with pytest.raises(EditorialError):
        apply_transition(structure, A.DEPRECATE, editor, note="Prueba.")
    assert structure.can_be_deleted


@override_settings(ANATOMY_ALLOW_FICTITIOUS_CONTENT=False)
def test_fictitious_content_cannot_be_published_where_not_allowed(editor, reviewer) -> None:
    structure = apply_transition(make_structure(), A.SUBMIT, editor)
    structure = apply_transition(structure, A.VERIFY, reviewer)

    with pytest.raises(EditorialError) as excinfo:
        apply_transition(structure, A.PUBLISH, reviewer)

    assert "datos ficticios" in messages(excinfo)
    assert not PublishedStructure.objects.exists()


def test_real_content_needs_verifiable_and_real_sources(editor) -> None:
    structure = make_structure(fictitious=False, cite=False)
    unverifiable = make_source(url="", is_fictitious=False)
    fictitious = make_source(is_fictitious=True)
    structure.citations.create(source=unverifiable)
    structure.citations.create(source=fictitious)

    with pytest.raises(EditorialError) as excinfo:
        apply_transition(structure, A.SUBMIT, editor)

    text = messages(excinfo)
    assert "DOI, PMID, ISBN o URL" in text
    assert "fuente ficticia" in text


def test_real_relationships_cannot_connect_fictitious_structures(editor) -> None:
    nerve = make_structure(structure_type="NERVE", system="peripheral-nervous")
    muscle = make_structure()
    relationship = make_relationship(nerve, muscle, "INNERVATES", fictitious=False, cite=False)
    relationship.citations.create(source=make_source(is_fictitious=False))

    with pytest.raises(EditorialError) as excinfo:
        apply_transition(relationship, A.SUBMIT, editor)

    assert "estructuras ficticias" in messages(excinfo)


def test_relationship_workflow_projects_the_relationship(editor, reviewer) -> None:
    nerve = make_structure("Nervio A", structure_type="NERVE", system="peripheral-nervous")
    muscle = make_structure("Músculo C")
    relationship = make_relationship(nerve, muscle, "INNERVATES", modality="MOTOR")

    relationship = publish(relationship, editor, reviewer)

    published = PublishedRelationship.objects.get(relationship=relationship)
    assert published.data["type"] == "INNERVATES"
    assert published.data["inverse_type"] == "INNERVATED_BY"
    assert published.data["modality"] == "MOTOR"
    assert published.source_id == nerve.pk


def test_snapshot_includes_details_landmarks_variants_and_hierarchy(editor, reviewer) -> None:
    parent = publish(make_structure("Región muscular"), editor, reviewer)
    structure = make_structure("Músculo D")
    MuscleDetail.objects.create(structure=structure, action_es="Acción ficticia.")
    landmark = AnatomicalLandmark.objects.create(
        structure=structure, landmark_type="OTHER", name_es="Punto A", name_en="Point A"
    )
    variant = AnatomicalVariant.objects.create(
        structure=structure, title_es="Variante A", description_es="Variante ficticia."
    )
    StructureHierarchy.objects.create(parent=parent, child=structure)

    structure = publish(structure, editor, reviewer)

    card = PublishedStructure.objects.get(structure=structure).card
    assert card["details"]["kind"] == "muscle"
    assert card["details"]["action"]["es"] == "Acción ficticia."
    assert card["landmarks"][0]["id"] == str(landmark.pk)
    assert card["variants"][0]["id"] == str(variant.pk)
    assert PublishedVariant.objects.filter(structure=structure).count() == 1
    assert PublishedHierarchyEdge.objects.get(child=structure).parent_id == parent.pk
