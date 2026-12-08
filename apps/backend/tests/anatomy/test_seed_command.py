"""Comando seed_fictitious_content: solo donde se permiten datos ficticios."""

from io import StringIO

import pytest
from django.core.management import CommandError, call_command
from django.test import override_settings

from apps.anatomy.models import PublishedRelationship, PublishedStructure

pytestmark = pytest.mark.django_db


def test_seed_creates_published_fictitious_content(bare_client) -> None:
    call_command("seed_fictitious_content", stdout=StringIO())

    assert PublishedStructure.objects.filter(is_fictitious=True).count() == 7
    assert PublishedRelationship.objects.count() == 6
    assert not PublishedStructure.objects.exclude(name_es__startswith="[FICTICIO]").exists()
    assets = bare_client.get("/api/v1/anatomy/assets/").json()["results"]
    manifest = bare_client.get(f"/api/v1/anatomy/assets/{assets[0]['id']}/manifest/").json()
    assert len(manifest["nodes"]) == 4


def test_seed_refuses_to_duplicate_and_can_reset() -> None:
    call_command("seed_fictitious_content", stdout=StringIO())

    with pytest.raises(CommandError):
        call_command("seed_fictitious_content", stdout=StringIO())
    call_command("seed_fictitious_content", "--reset", stdout=StringIO())
    assert PublishedStructure.objects.count() == 7


@override_settings(ANATOMY_ALLOW_FICTITIOUS_CONTENT=False)
def test_seed_refuses_to_run_where_fictitious_data_is_not_allowed() -> None:
    with pytest.raises(CommandError):
        call_command("seed_fictitious_content")
