"""Revisión académica progresiva (ADR 0032): reglas, estado por versión, historial, API y
administración. Todo el contenido es FICTICIO aunque algunas unidades se marquen como reales
para ejercitar las reglas del contenido real."""

from datetime import date

import pytest
from django.db import IntegrityError
from django.test import Client

from apps.accounts.models import User
from apps.accounts.roles import RoleCode
from apps.accounts.services import assign_role, register_user
from apps.anatomy.models import PublishedRelationship, PublishedStructure
from apps.anatomy.services.editorial import apply_transition
from apps.core.editorial import AcademicStatus
from apps.core.editorial import EditorialAction as A
from apps.core.models import AuditAction, AuditLog
from apps.review.choices import ReviewAspect, ReviewDecision
from apps.review.models import AcademicReview, ReviewerProfile
from apps.review.services import ReviewError, history, record_review, review_blockers
from tests.anatomy.factories import make_relationship, make_structure, publish
from tests.learning.factories import make_lesson, make_world

pytestmark = pytest.mark.django_db


def make_reviewer(email: str = "revision.academica@example.com", profile: bool = True) -> User:
    user = register_user(
        email=email, password="Contraseña-de-prueba-1", first_name="Rev", last_name="Prueba"
    )
    assign_role(user, RoleCode.ACADEMIC_REVIEWER)
    if profile:
        ReviewerProfile.objects.create(
            user=user,
            qualification="[FICTICIO] Doctorado en Anatomía Humana",
            institution="[FICTICIO] Universidad de prueba",
            active_since=date(2026, 12, 13),
        )
    return user


@pytest.fixture
def academic(db) -> User:
    return make_reviewer()


@pytest.fixture
def real_structure(editor, reviewer):
    return publish(make_structure("Estructura real", fictitious=False), editor, reviewer)


def published(structure) -> PublishedStructure:
    return PublishedStructure.objects.get(pk=structure.pk)


def test_publishing_real_content_leaves_it_pending_and_records_who_prepared_it(
    real_structure, editor, reviewer
) -> None:
    row = published(real_structure)

    assert row.academic_status == AcademicStatus.PENDING
    assert row.academic_reviewed_at is None
    assert set(row.prepared_by) == {editor.pk, reviewer.pk}


def test_fictitious_content_is_not_applicable_and_is_not_reviewed(
    editor, reviewer, academic
) -> None:
    structure = publish(make_structure(), editor, reviewer)

    assert published(structure).academic_status == AcademicStatus.NOT_APPLICABLE
    assert review_blockers(structure, academic) == ["Los datos ficticios no se revisan."]


def test_only_registered_academic_reviewers_can_review(real_structure, editor) -> None:
    without_profile = make_reviewer("sin.perfil@example.com", profile=False)
    third_editor = register_user(
        email="otro.editor@example.com",
        password="Contraseña-de-prueba-1",
        first_name="Otro",
        last_name="Prueba",
    )
    assign_role(third_editor, RoleCode.ANATOMY_EDITOR)

    for user in (without_profile, third_editor):
        with pytest.raises(ReviewError) as excinfo:
            record_review(real_structure, user, ReviewDecision.APPROVED)
        assert "titulación registrada" in str(excinfo.value)
    assert not AcademicReview.objects.exists()


def test_who_prepared_the_version_cannot_review_it(real_structure, editor) -> None:
    assign_role(editor, RoleCode.ACADEMIC_REVIEWER)
    ReviewerProfile.objects.create(
        user=editor, qualification="[FICTICIO] Grado en Medicina", active_since=date(2026, 1, 1)
    )

    assert review_blockers(real_structure, editor) == [
        "La revisión académica la hace alguien que no preparó esta versión."
    ]


def test_unpublished_content_cannot_be_reviewed(editor, academic) -> None:
    draft = make_structure(fictitious=False)

    assert review_blockers(draft, academic) == ["Solo se revisa el contenido publicado."]


def test_approval_updates_the_status_the_history_and_the_audit(real_structure, academic) -> None:
    review = record_review(
        real_structure,
        academic,
        ReviewDecision.APPROVED,
        aspects=[ReviewAspect.NOMENCLATURE, ReviewAspect.LOCATION, ReviewAspect.NOMENCLATURE],
    )

    row = published(real_structure)
    assert row.academic_status == AcademicStatus.APPROVED
    assert row.academic_reviewed_at == review.created_at
    assert review.version == 1
    assert review.aspects == ["LOCATION", "NOMENCLATURE"]
    assert list(history(real_structure)) == [review]
    log = AuditLog.objects.get(action=AuditAction.ACADEMIC_REVIEW)
    assert log.actor == academic
    assert log.target_id == str(real_structure.pk)
    assert log.changes == {"version": 1, "decision": "APPROVED", "aspects": review.aspects}


def test_returning_for_correction_requires_observations_and_aspects(
    real_structure, academic
) -> None:
    with pytest.raises(ReviewError) as excinfo:
        record_review(real_structure, academic, ReviewDecision.CHANGES_REQUESTED)

    assert excinfo.value.messages == [
        "Escribe las observaciones.",
        "Indica qué aspectos hay que corregir.",
    ]
    review = record_review(
        real_structure,
        academic,
        ReviewDecision.CHANGES_REQUESTED,
        aspects=[ReviewAspect.MORPHOLOGY],
        observations="[FICTICIO] La descripción de la forma es incompleta.",
        corrections="[FICTICIO] Añadir las caras y los bordes.",
    )
    assert published(real_structure).academic_status == AcademicStatus.CHANGES_REQUESTED
    assert review.corrections.startswith("[FICTICIO] Añadir")


def test_unknown_decisions_and_aspects_are_refused(real_structure, academic) -> None:
    with pytest.raises(ReviewError) as excinfo:
        record_review(real_structure, academic, "MAYBE", aspects=["COLOUR"], observations="x")

    assert excinfo.value.messages == [
        "Decisión de revisión desconocida.",
        "Aspecto de revisión desconocido.",
    ]


def test_an_observation_does_not_change_the_status(real_structure, academic) -> None:
    record_review(real_structure, academic, ReviewDecision.APPROVED)
    record_review(real_structure, academic, ReviewDecision.COMMENT, observations="[FICTICIO] Nota.")

    assert published(real_structure).academic_status == AcademicStatus.APPROVED
    assert history(real_structure).count() == 2


def test_each_new_version_is_pending_again(real_structure, editor, reviewer, academic) -> None:
    record_review(real_structure, academic, ReviewDecision.APPROVED)

    revision = apply_transition(real_structure, A.REVISE, editor)
    # Durante la revisión editorial la versión publicada sigue aprobada.
    assert published(revision).academic_status == AcademicStatus.APPROVED
    revision = publish(revision, editor, reviewer)

    row = published(revision)
    assert (row.version, row.academic_status) == (2, AcademicStatus.PENDING)
    assert [review.version for review in history(revision)] == [1]


def test_the_database_refuses_a_return_without_observations(real_structure, academic) -> None:
    with pytest.raises(IntegrityError):
        AcademicReview.objects.create(
            entity_type="STRUCTURE",
            entity_id=real_structure.pk,
            version=1,
            entity_repr="x",
            reviewer=academic,
            decision=ReviewDecision.CHANGES_REQUESTED,
        )


def test_relationships_are_reviewed_like_structures(editor, reviewer, academic) -> None:
    nerve = publish(
        make_structure(
            "Nervio real", structure_type="NERVE", system="peripheral-nervous", fictitious=False
        ),
        editor,
        reviewer,
    )
    muscle = publish(make_structure("Músculo real", fictitious=False), editor, reviewer)
    relationship = publish(
        make_relationship(nerve, muscle, "INNERVATES", modality="MOTOR", fictitious=False),
        editor,
        reviewer,
    )

    record_review(
        relationship,
        academic,
        ReviewDecision.CHANGES_REQUESTED,
        aspects=[ReviewAspect.INNERVATION],
        observations="[FICTICIO] Falta el ramo.",
    )

    row = PublishedRelationship.objects.get(pk=relationship.pk)
    assert row.academic_status == AcademicStatus.CHANGES_REQUESTED


# --- API pública --------------------------------------------------------------------------


def test_the_card_and_the_relations_show_the_academic_review(
    api_client, editor, reviewer, academic
) -> None:
    nerve = publish(
        make_structure(
            "Nervio", structure_type="NERVE", system="peripheral-nervous", fictitious=False
        ),
        editor,
        reviewer,
    )
    muscle = publish(make_structure("Músculo", fictitious=False), editor, reviewer)
    publish(
        make_relationship(nerve, muscle, "INNERVATES", modality="MOTOR", fictitious=False),
        editor,
        reviewer,
    )
    review = record_review(muscle, academic, ReviewDecision.APPROVED)

    card = api_client.get(f"/api/v1/anatomy/structures/{muscle.pk}/").json()
    assert card["academic_review"]["status"] == "APPROVED"
    assert card["academic_review"]["reviewed_at"].startswith(review.created_at.date().isoformat())
    relations = api_client.get(f"/api/v1/anatomy/structures/{muscle.pk}/relations/").json()
    assert relations["results"][0]["academic_review"] == {"status": "PENDING", "reviewed_at": None}


def test_learning_items_show_the_academic_review(api_client, editor, reviewer) -> None:
    world = make_world(editor, reviewer)
    publish(make_lesson(world, slug="leccion-ficticia"), editor, reviewer)

    listing = api_client.get("/api/v1/learning/lessons/").json()
    detail = api_client.get("/api/v1/learning/lessons/leccion-ficticia/").json()

    expected = {"status": "NOT_APPLICABLE", "reviewed_at": None}
    assert listing["results"][0]["academic_review"] == expected
    assert detail["academic_review"] == expected


# --- Administración -------------------------------------------------------------------------


def client_for(user: User) -> Client:
    client = Client()
    client.force_login(user)
    return client


def review_url(structure, suffix: str = "academic-review/") -> str:
    return f"/admin/anatomy/anatomicalstructure/{structure.pk}/{suffix}"


def test_the_reviewer_reads_the_content_but_cannot_edit_it(real_structure, academic) -> None:
    client = client_for(academic)

    page = client.get(review_url(real_structure, "change/"))
    assert page.status_code == 200
    content = page.content.decode()
    assert "Revisión académica de la versión 1" in content
    assert "Pendiente de revisión académica" in content
    assert review_url(real_structure) in content
    assert client.get("/admin/anatomy/anatomicalstructure/add/").status_code == 403
    assert client.get("/admin/assets/provenancerecord/").status_code == 403


def test_the_reviewer_records_a_review_from_the_admin(real_structure, academic) -> None:
    client = client_for(academic)
    assert "Registrar la revisión" in client.get(review_url(real_structure)).content.decode()

    response = client.post(
        review_url(real_structure),
        {"decision": "CHANGES_REQUESTED", "aspects": ["NOMENCLATURE"], "observations": ""},
    )
    assert response.status_code == 200
    assert "Escribe las observaciones." in response.content.decode()

    response = client.post(
        review_url(real_structure),
        {
            "decision": "CHANGES_REQUESTED",
            "aspects": ["NOMENCLATURE"],
            "observations": "[FICTICIO] El nombre latino no sigue la TA2.",
            "corrections": "[FICTICIO] Usar el término de la TA2.",
        },
    )
    assert response.status_code == 302
    assert response["Location"] == review_url(real_structure, "change/")
    assert published(real_structure).academic_status == AcademicStatus.CHANGES_REQUESTED
    page = client.get(review_url(real_structure)).content.decode()
    assert "[FICTICIO] El nombre latino no sigue la TA2." in page
    assert "Nomenclatura" in page


def test_editors_see_the_history_but_not_the_form(real_structure, editor, academic) -> None:
    record_review(real_structure, academic, ReviewDecision.APPROVED)

    page = client_for(editor).get(review_url(real_structure)).content.decode()

    assert "Registrar la revisión" not in page
    assert "Solo los revisores académicos" in page
    assert "Aprobar" in page
    response = client_for(editor).post(review_url(real_structure), {"decision": "APPROVED"})
    assert response.status_code == 200
    assert history(real_structure).count() == 1


def test_the_review_history_is_read_only(real_structure, academic, superuser) -> None:
    review = record_review(real_structure, academic, ReviewDecision.APPROVED)
    client = client_for(superuser)
    url = f"/admin/review/academicreview/{review.pk}/"

    assert client.get(f"{url}change/").status_code == 200
    assert client.get(f"{url}delete/").status_code == 403
    assert client.get("/admin/review/academicreview/add/").status_code == 403
    assert client_for(academic).get("/admin/review/academicreview/").status_code == 200


def test_only_system_administrators_manage_reviewer_profiles(academic, editor) -> None:
    assert client_for(academic).get("/admin/review/reviewerprofile/").status_code == 403
    assert client_for(editor).get("/admin/review/reviewerprofile/").status_code == 403


def test_the_structure_list_filters_by_academic_status(real_structure, academic, editor) -> None:
    pending = client_for(editor).get("/admin/anatomy/anatomicalstructure/?academic_status=PENDING")
    approved = client_for(editor).get(
        "/admin/anatomy/anatomicalstructure/?academic_status=APPROVED"
    )

    assert real_structure.code in pending.content.decode()
    assert real_structure.code not in approved.content.decode()


def test_the_status_of_a_version_without_decisions(real_structure, academic) -> None:
    from apps.review.status import status_for

    assert status_for("STRUCTURE", real_structure.pk, 1, is_fictitious=True) == (
        AcademicStatus.NOT_APPLICABLE,
        None,
    )
    record_review(real_structure, academic, ReviewDecision.COMMENT, observations="[FICTICIO] x")
    assert status_for("STRUCTURE", real_structure.pk, 1, is_fictitious=False) == (
        AcademicStatus.PENDING,
        None,
    )
    assert str(ReviewerProfile.objects.get(user=academic)).endswith(
        "([FICTICIO] Doctorado en Anatomía Humana)"
    )


def test_the_summary_shows_the_date_of_the_decision(real_structure, academic, editor) -> None:
    record_review(real_structure, academic, ReviewDecision.APPROVED)

    page = client_for(editor).get(review_url(real_structure, "change/")).content.decode()

    assert "Aprobado por un revisor académico (" in page


def test_the_review_page_needs_an_existing_object_and_access(real_structure, student) -> None:
    missing = "/admin/anatomy/anatomicalstructure/00000000-0000-4000-8000-000000000000/"
    editor_client = client_for(make_reviewer("otra.revision@example.com"))

    assert editor_client.get(f"{missing}academic-review/").status_code == 404
    response = client_for(student).get(review_url(real_structure))
    assert response.status_code == 302
    assert response["Location"].startswith("/admin/login/")
