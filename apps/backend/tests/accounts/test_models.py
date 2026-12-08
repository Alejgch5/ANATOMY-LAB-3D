import pytest
from django.db import IntegrityError

from apps.accounts.models import Role, User
from apps.accounts.roles import RoleCode
from apps.accounts.services import EmailAlreadyRegisteredError, assign_role, register_user

pytestmark = pytest.mark.django_db


def test_roles_catalog_is_seeded_by_migration() -> None:
    assert set(Role.objects.values_list("code", flat=True)) == set(RoleCode.values)


def test_email_is_normalized_to_lowercase() -> None:
    user = User.objects.create_user(email="  Mixto.Ficticio@EXAMPLE.com ", password="x")
    assert user.email == "mixto.ficticio@example.com"


def test_database_rejects_emails_that_differ_only_in_case() -> None:
    User.objects.create_user(email="unico.ficticio@example.com", password="x")
    with pytest.raises(IntegrityError):
        # bulk_create omite save(): la restricción Lower(email) actúa en la base de datos.
        User.objects.bulk_create([User(email="UNICO.ficticio@example.com")])


def test_register_user_assigns_student_role(student: User) -> None:
    assert student.role_codes == frozenset({RoleCode.STUDENT})
    assert student.has_role(RoleCode.STUDENT)
    assert not student.has_role(RoleCode.ANATOMY_EDITOR)
    assert student.check_password("Ficticia-Segura-2026!")


def test_register_user_rejects_duplicate_email_ignoring_case(student: User) -> None:
    with pytest.raises(EmailAlreadyRegisteredError):
        register_user(
            email="ESTUDIANTE.FICTICIA@example.com",
            password="Otra-Clave-2026!",
            first_name="Otra",
            last_name="Persona",
        )


def test_assign_role_is_idempotent_and_refreshes_cache(student: User) -> None:
    assert not student.has_role(RoleCode.TEACHER)
    assign_role(student, RoleCode.TEACHER)
    assign_role(student, RoleCode.TEACHER)
    assert student.has_role(RoleCode.TEACHER)
    assert student.role_assignments.count() == 2  # STUDENT + TEACHER


def test_create_superuser_gets_system_admin_role(superuser: User) -> None:
    assert superuser.is_staff
    assert superuser.is_superuser
    assert RoleCode.SYSTEM_ADMIN in superuser.role_codes
    # Los superusuarios se consideran poseedores de cualquier rol.
    assert superuser.has_role(RoleCode.ANATOMY_EDITOR)


def test_create_user_requires_email() -> None:
    with pytest.raises(ValueError, match="correo"):
        User.objects.create_user(email="", password="x")
