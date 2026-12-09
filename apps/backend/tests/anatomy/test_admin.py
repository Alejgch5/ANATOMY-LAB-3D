"""Herramienta editorial: acceso por roles, edición solo en borrador y transiciones."""

import pytest
from django.test import Client

from apps.accounts.models import User
from apps.accounts.roles import RoleCode
from apps.accounts.services import assign_role, register_user
from apps.anatomy.models import AnatomicalStructure
from apps.anatomy.services.editorial import apply_transition
from apps.assets.choices import MappingStatus, ProvenanceStatus
from apps.assets.models import AssetStructureMapping, ProvenanceRecord
from apps.core.editorial import EditorialAction as A
from apps.core.editorial import EditorialStatus as S
from apps.core.models import AuditAction, AuditLog
from apps.references.models import BibliographicSource
from tests.assets.factories import make_asset, make_provenance
from tests.conftest import TEST_PASSWORD

from .factories import make_source, make_structure, publish

pytestmark = pytest.mark.django_db

ADMIN = "/admin"


def client_for(user: User) -> Client:
    client = Client()
    client.force_login(user)
    return client


def structure_url(structure: AnatomicalStructure, suffix: str = "change/") -> str:
    return f"{ADMIN}/anatomy/anatomicalstructure/{structure.pk}/{suffix}"


@pytest.fixture
def system_admin(db) -> User:
    user = register_user(
        email="sistemas.ficticio@example.com",
        password=TEST_PASSWORD,
        first_name="Sara",
        last_name="Prueba",
    )
    assign_role(user, RoleCode.SYSTEM_ADMIN)
    return user


# --- Acceso ---------------------------------------------------------------------------------


def test_editors_log_in_by_role_without_staff_flag(editor) -> None:
    assert not editor.is_staff
    client = Client()

    response = client.post(f"{ADMIN}/login/", {"username": editor.email, "password": TEST_PASSWORD})

    assert response.status_code == 302
    assert client.get(f"{ADMIN}/").status_code == 200


def test_students_cannot_enter_the_administration(student) -> None:
    client = Client()

    response = client.post(
        f"{ADMIN}/login/", {"username": student.email, "password": TEST_PASSWORD}
    )

    assert response.status_code == 200
    assert "administración editorial" in response.content.decode()
    assert client_for(student).get(f"{ADMIN}/").status_code == 302  # al inicio de sesión


def test_editors_see_content_but_not_accounts_or_audit(editor) -> None:
    client = client_for(editor)

    index = client.get(f"{ADMIN}/").content.decode()
    assert "/admin/anatomy/anatomicalstructure/" in index
    assert "/admin/accounts/user/" not in index
    assert client.get(f"{ADMIN}/accounts/user/").status_code == 403
    assert client.get(f"{ADMIN}/core/auditlog/").status_code == 403


def test_system_admins_manage_accounts_and_audit(system_admin) -> None:
    client = client_for(system_admin)

    assert client.get(f"{ADMIN}/accounts/user/").status_code == 200
    assert client.get(f"{ADMIN}/core/auditlog/").status_code == 200


# --- Edición y transiciones -------------------------------------------------------------------


def test_drafts_are_editable_and_other_states_read_only(editor) -> None:
    structure = make_structure("Músculo editable")
    client = client_for(editor)

    draft_page = client.get(structure_url(structure)).content.decode()
    assert 'name="names-0-text"' in draft_page
    assert 'name="_save"' in draft_page

    apply_transition(structure, A.SUBMIT, editor)
    review_page = client.get(structure_url(structure)).content.decode()
    assert 'name="names-0-text"' not in review_page
    assert 'name="_save"' not in review_page
    assert "Solo se pueden editar los borradores" in review_page


def test_transition_buttons_follow_roles_and_four_eyes(editor, reviewer) -> None:
    structure = apply_transition(make_structure(), A.SUBMIT, editor)

    author_page = client_for(editor).get(structure_url(structure)).content.decode()
    reviewer_page = client_for(reviewer).get(structure_url(structure)).content.decode()

    verify_url = structure_url(structure, f"action/{A.VERIFY}/")
    assert verify_url not in author_page
    assert verify_url in reviewer_page


def test_transitions_are_confirmed_and_applied(editor, reviewer) -> None:
    structure = make_structure()
    client = client_for(editor)
    url = structure_url(structure, f"action/{A.SUBMIT}/")

    assert "Confirma «Enviar a revisión»" in client.get(url).content.decode()
    response = client.post(url, {"note": "Lista para revisar."})

    assert response.status_code == 302
    structure.refresh_from_db()
    assert structure.editorial_status == S.UNDER_REVIEW
    assert AuditLog.objects.filter(
        action=AuditAction.TRANSITION,
        target_id=str(structure.pk),
        changes__note="Lista para revisar.",
    ).exists()


def test_failed_transitions_report_the_reasons(editor) -> None:
    structure = make_structure(cite=False)
    client = client_for(editor)

    response = client.post(structure_url(structure, f"action/{A.SUBMIT}/"), follow=True)

    assert "Añade al menos una cita" in response.content.decode()
    structure.refresh_from_db()
    assert structure.editorial_status == S.DRAFT


def test_notes_are_required_where_the_workflow_asks_for_them(editor, reviewer) -> None:
    structure = publish(make_structure(), editor, reviewer)
    url = structure_url(structure, f"action/{A.DEPRECATE}/")

    response = client_for(editor).post(url, {"note": ""})

    assert response.status_code == 200
    assert "Explica el motivo en la nota" in response.content.decode()
    structure.refresh_from_db()
    assert structure.editorial_status == S.PUBLISHED


def test_only_never_published_drafts_can_be_deleted(editor, reviewer) -> None:
    client = client_for(editor)
    draft = make_structure()
    published = publish(make_structure(), editor, reviewer)

    assert client.get(structure_url(draft, "delete/")).status_code == 200
    assert client.get(structure_url(published, "delete/")).status_code == 403
    changelist = client.get(f"{ADMIN}/anatomy/anatomicalstructure/").content.decode()
    assert "delete_selected" not in changelist


# --- Auditoría ------------------------------------------------------------------------------


def test_admin_changes_are_audited(editor) -> None:
    source = make_source(title="[FICTICIO] Título original")
    url = f"{ADMIN}/references/bibliographicsource/{source.pk}/change/"

    response = client_for(editor).post(
        url,
        {
            "source_type": source.source_type,
            "title": "[FICTICIO] Título corregido",
            "authors": source.authors,
            "year": source.year,
            "url": source.url,
            "is_fictitious": "on",
        },
    )

    assert response.status_code == 302
    entry = AuditLog.objects.get(action=AuditAction.UPDATE, target_id=str(source.pk))
    assert entry.actor == editor
    assert entry.changes["title"]["new"] == "[FICTICIO] Título corregido"
    assert BibliographicSource.objects.get(pk=source.pk).title == "[FICTICIO] Título corregido"


# --- Cuentas ---------------------------------------------------------------------------------


def user_change_data(user: User, **extra) -> dict:
    return {
        "email": user.email,
        "first_name": user.first_name,
        "last_name": user.last_name,
        "is_active": "on",
        "role_assignments-TOTAL_FORMS": "0",
        "role_assignments-INITIAL_FORMS": "0",
        "role_assignments-MIN_NUM_FORMS": "0",
        "role_assignments-MAX_NUM_FORMS": "1000",
        **extra,
    }


def test_role_grants_are_audited_with_who_granted_them(system_admin, student) -> None:
    url = f"{ADMIN}/accounts/user/{student.pk}/change/"
    data = user_change_data(
        student,
        **{
            "role_assignments-TOTAL_FORMS": "2",
            "role_assignments-INITIAL_FORMS": "1",
            "role_assignments-0-id": str(student.role_assignments.get().pk),
            "role_assignments-0-user": str(student.pk),
            "role_assignments-0-role": RoleCode.STUDENT,
            "role_assignments-1-user": str(student.pk),
            "role_assignments-1-role": RoleCode.TEACHER,
        },
    )

    response = client_for(system_admin).post(url, data)

    assert response.status_code == 302, response.content.decode()[:2000]
    assignment = student.role_assignments.get(role=RoleCode.TEACHER)
    assert assignment.granted_by == system_admin
    assert AuditLog.objects.filter(
        action=AuditAction.ROLE_GRANTED, target_id=str(student.pk), changes__role="TEACHER"
    ).exists()


def test_non_superuser_admins_cannot_escalate_privileges(system_admin, student, superuser) -> None:
    client = client_for(system_admin)
    url = f"{ADMIN}/accounts/user/{student.pk}/change/"

    client.post(url, user_change_data(student, is_superuser="on", is_staff="on"))

    student.refresh_from_db()
    assert not student.is_superuser
    assert not student.is_staff
    superuser_page = client.get(f"{ADMIN}/accounts/user/{superuser.pk}/change/")
    assert 'name="_save"' not in superuser_page.content.decode()


# --- Procedencia y mapeo --------------------------------------------------------------------


def test_only_system_admins_see_provenance_approval(editor, system_admin) -> None:
    record = make_provenance()
    url = f"{ADMIN}/assets/provenancerecord/{record.pk}/change/"
    approve = f"{ADMIN}/assets/provenancerecord/{record.pk}/action/approve/"

    assert approve not in client_for(editor).get(url).content.decode()
    assert approve in client_for(system_admin).get(url).content.decode()

    client_for(system_admin).post(approve, {"note": ""})
    record.refresh_from_db()
    assert record.status == ProvenanceStatus.APPROVED


def test_incomplete_provenance_shows_pending_steps(system_admin) -> None:
    record = ProvenanceRecord.objects.get(code="PRV-0003")

    page = client_for(system_admin).get(f"{ADMIN}/assets/provenancerecord/{record.pk}/change/")

    assert "Pasos pendientes" in page.content.decode()


def test_bulk_verification_of_node_mappings(editor) -> None:
    asset = make_asset(make_provenance())
    mapping = AssetStructureMapping.objects.create(
        asset=asset, node_name="nodo_x", structure=make_structure()
    )

    client_for(editor).post(
        f"{ADMIN}/assets/assetstructuremapping/",
        {"action": "verify_selected", "_selected_action": [str(mapping.pk)]},
    )

    mapping.refresh_from_db()
    assert mapping.status == MappingStatus.VERIFIED
    assert mapping.verified_by == editor
