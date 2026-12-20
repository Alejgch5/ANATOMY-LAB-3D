"""Evaluaciones configuradas: validación, herramienta editorial, datos ficticios y dominio.

Todo el contenido es FICTICIO.
"""

from io import StringIO

import pytest
from django.core.exceptions import ValidationError
from django.core.management import call_command
from django.test import Client
from django.utils import timezone

from apps.assessments.models import Assessment, Attempt
from apps.assets.choices import AssetStatus, ProvenanceStatus
from apps.assets.models import AnatomicalAsset
from apps.core.models import AuditAction, AuditLog
from apps.progress.models import MasteryLevel, StructureMastery
from apps.progress.services import _mark_studied, record_assessment
from tests.anatomy.factories import make_structure, publish
from tests.assets.factories import make_provenance

pytestmark = pytest.mark.django_db


@pytest.fixture
def model() -> AnatomicalAsset:
    return AnatomicalAsset.objects.create(
        title="[FICTICIO] Modelo de evaluación",
        provenance=make_provenance(status=ProvenanceStatus.APPROVED),
        status=AssetStatus.APPROVED,
        is_fictitious=True,
    )


def errors_of(assessment: Assessment) -> dict[str, list[str]]:
    with pytest.raises(ValidationError) as caught:
        assessment.full_clean()
    return caught.value.message_dict


def test_assessments_are_validated(model) -> None:
    base = {"title_es": "[FICTICIO] Evaluación", "question_count": 5, "is_fictitious": True}

    assert set(errors_of(Assessment(slug="statistics", kinds=["SYSTEM"], **base))) == {"slug"}
    assert "kinds" in errors_of(Assessment(slug="a", kinds=["SYSTEM", "SYSTEM"], **base))
    assert errors_of(Assessment(slug="b", kinds=["SPOTTER"], **base))["asset"] == [
        "Las preguntas 3D necesitan un modelo 3D aprobado."
    ]
    unknown = errors_of(
        Assessment(slug="c", kinds=["SYSTEM"], system_codes=["x"], region_codes=["y"], **base)
    )
    assert unknown["system_codes"] == ["Sistemas desconocidos: x."]
    assert unknown["region_codes"] == ["Regiones desconocidas: y."]
    mixed = Assessment(slug="d", kinds=["SPOTTER"], asset=model, **{**base, "is_fictitious": False})
    assert errors_of(mixed)["asset"] == ["No se puede mezclar contenido real y ficticio."]
    model.status = AssetStatus.PROPOSED
    model.save()
    assert errors_of(Assessment(slug="e", kinds=["SPOTTER"], asset=model, **base))["asset"] == [
        "Elige un modelo 3D aprobado."
    ]
    model.status = AssetStatus.APPROVED
    model.save()
    Assessment(slug="f", kinds=["SPOTTER", "SYSTEM"], asset=model, **base).full_clean()


def test_editors_configure_and_publish_assessments_in_the_admin(editor, model, student) -> None:
    client = Client()
    client.force_login(editor)

    assert client.get("/admin/assessments/assessment/add/").status_code == 200
    response = client.post(
        "/admin/assessments/assessment/add/",
        {
            "title_es": "[FICTICIO] Spotter de prueba",
            "title_en": "",
            "slug": "spotter-de-prueba",
            "description_es": "",
            "description_en": "",
            "kinds": ["SPOTTER"],
            "region_codes": ["upper-limb"],
            "asset": str(model.pk),
            "mode": "EXAM",
            "question_count": "4",
            "time_limit_minutes": "10",
            "station_seconds": "45",
            "passing_percent": "60",
            "is_published": "on",
            "is_fictitious": "on",
        },
    )

    assert response.status_code == 302, response.content.decode()[:2000]
    created = Assessment.objects.get(slug="spotter-de-prueba")
    assert created.kinds == ["SPOTTER"]
    assert created.region_codes == ["upper-limb"]
    assert created.published_at is not None
    assert created.created_by == editor
    assert AuditLog.objects.filter(action=AuditAction.CREATE, target_id=str(created.pk)).exists()
    student_client = Client()
    student_client.force_login(student)
    assert student_client.get("/admin/assessments/assessment/").status_code == 302


def test_the_seed_publishes_two_fictitious_assessments_that_can_be_taken(student) -> None:
    call_command("seed_fictitious_content", stdout=StringIO())

    assessments = {item.slug: item for item in Assessment.objects.all()}
    assert set(assessments) == {"practica-ficticia-del-brazo", "spotter-ficticio-cronometrado"}
    assert all(item.is_published and item.is_fictitious for item in assessments.values())
    spotter = assessments["spotter-ficticio-cronometrado"]
    assert (spotter.mode, spotter.station_seconds, spotter.passing_percent) == ("EXAM", 45, 50)

    from apps.assessments import services

    attempt = services.start(student, services.settings_of(spotter))
    assert attempt.question_count == 4
    assert {item.kind for item in attempt.items.all()} == {"SPOTTER"}
    call_command("seed_fictitious_content", "--reset", stdout=StringIO())
    assert not Attempt.objects.filter(pk=attempt.pk).exists()
    assert Assessment.objects.count() == 2


def test_completing_an_activity_never_lowers_a_mastered_structure(editor, reviewer, student):
    structure = publish(make_structure("Hueso"), editor, reviewer)
    now = timezone.now()
    for _ in range(3):
        record_assessment(student, structure.pk, True, now)

    class Published:
        data = {"structures": [{"id": str(structure.pk)}]}

    _mark_studied(student, Published, now)

    mastery = StructureMastery.objects.get(user=student, structure=structure)
    assert mastery.level == MasteryLevel.MASTERED
    assert mastery.times_studied == 1
    record_assessment(student, structure.pk, False, now)
    mastery.refresh_from_db()
    assert mastery.level == MasteryLevel.STUDIED  # vuelve a «estudiada», no a «vista»
