"""Comando seed_fictitious_institution: solo con datos ficticios y después de sembrarlos."""

from io import StringIO

import pytest
from django.core.management import CommandError, call_command

from apps.institutions.models import Course, CourseItem, Enrollment, Institution, Membership
from apps.subscriptions.models import InstitutionLicense
from tests.conftest import TEST_PASSWORD, login

pytestmark = pytest.mark.django_db


def test_the_institution_needs_the_fictitious_content_first() -> None:
    with pytest.raises(CommandError, match="seed_fictitious_content"):
        call_command("seed_fictitious_institution", stdout=StringIO())


def test_the_seed_creates_a_working_course(api_client, settings) -> None:
    call_command("seed_fictitious_content", stdout=StringIO())
    output = StringIO()
    call_command("seed_fictitious_institution", password=TEST_PASSWORD, stdout=output)
    institution = Institution.objects.get(is_fictitious=True)
    assert institution.name.startswith("[FICTICIO]")
    course = Course.objects.get(institution=institution)
    assert course.join_code == "ANATEJEM"
    assert course.status == "ACTIVE"
    assert CourseItem.objects.filter(module__course=course).count() == 4
    assert Membership.objects.filter(institution=institution).count() == 3
    assert Enrollment.objects.filter(course=course, role="STUDENT").get().group.name == "Grupo A"
    # Con una licencia Institution FICTICIA vigente que incluye Plus (ADR 0050).
    license = InstitutionLicense.objects.get(institution=institution)
    assert license.reference.startswith("[FICTICIO]")
    assert license.is_current()
    assert license.includes_plus
    assert login(api_client, "admin.universidad@example.com").status_code == 200
    # Otra vez: hace falta --reset; con él se recrea y el seed general se puede reiniciar.
    with pytest.raises(CommandError, match="--reset"):
        call_command("seed_fictitious_institution", stdout=StringIO())
    call_command(
        "seed_fictitious_institution", reset=True, password=TEST_PASSWORD, stdout=StringIO()
    )
    call_command("seed_fictitious_content", reset=True, stdout=StringIO())
    assert not Institution.objects.exists()
    settings.ANATOMY_ALLOW_FICTITIOUS_CONTENT = False
    with pytest.raises(CommandError, match="ANATOMY_ALLOW_FICTITIOUS_CONTENT"):
        call_command("seed_fictitious_institution", stdout=StringIO())
