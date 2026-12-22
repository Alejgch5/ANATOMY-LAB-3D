"""Casos clínicos (Fase 6, ADR 0040): reglas de envío, publicación, API pública sin respuestas
y resolución en el laboratorio de evaluación.

Todo el contenido es FICTICIO (tests/learning/factories.py).
"""

import pytest
from django.test import Client
from rest_framework.test import APIClient

from apps.anatomy.models import ContentVersion
from apps.anatomy.services.editorial import EditorialError, apply_transition
from apps.assessments.models import Attempt
from apps.core.editorial import EditorialAction
from apps.learning.models import ClinicalQuestion, PublishedLearningItem
from apps.progress.models import StructureMastery
from tests.anatomy.factories import make_structure, publish
from tests.conftest import login

from .factories import World, make_case, make_world

pytestmark = pytest.mark.django_db
CASES = "/api/v1/learning/cases"
ATTEMPTS = "/api/v1/assessments/attempts/"


@pytest.fixture
def world(editor, reviewer) -> World:
    return make_world(editor, reviewer)


@pytest.fixture
def case(world, editor, reviewer):
    return publish(make_case(world, slug="caso-ficticio"), editor, reviewer)


@pytest.fixture
def client(api_client, student) -> APIClient:
    access = login(api_client, student.email).json()["access"]
    authenticated = APIClient()
    authenticated.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")
    return authenticated


def submit_errors(item, editor) -> list[str]:
    with pytest.raises(EditorialError) as exc:
        apply_transition(item, EditorialAction.SUBMIT, editor)
    return exc.value.messages


def test_a_case_needs_a_presentation_and_well_formed_questions(world, editor) -> None:
    empty = make_case(world, presentation_es="")
    empty.questions.all().delete()
    assert submit_errors(empty, editor) == [
        "Escribe la presentación clínica en español.",
        "Añade al menos una pregunta.",
    ]

    broken = make_case(world)
    first, second = broken.questions.all()
    ClinicalQuestion.objects.filter(pk=first.pk).update(option_c_es="", explanation_es="")
    ClinicalQuestion.objects.filter(pk=second.pk).update(option_d_es="", option_e_es="Sin la D")
    errors = submit_errors(broken, editor)

    assert "Pregunta 1: escribe la pregunta y la explicación en español." in errors
    assert "Pregunta 1: escribe al menos tres opciones en español, empezando por la A." in errors
    assert "Pregunta 2: escribe al menos tres opciones en español, empezando por la A." in errors


def test_the_correct_option_must_have_text_and_structures_must_be_published(world, editor) -> None:
    case = make_case(world)
    first, _second = case.questions.all()
    draft = make_structure("Borrador")
    ClinicalQuestion.objects.filter(pk=first.pk).update(correct_option="e", structure=draft)

    errors = submit_errors(case, editor)

    assert "Pregunta 1: la opción correcta no tiene texto." in errors
    assert any(error.startswith("Pregunta 1: la estructura") for error in errors)


def test_publishing_a_case_keeps_the_answers_out_of_the_public_api(
    case, world, bare_client
) -> None:
    published = PublishedLearningItem.objects.get(pk=case.pk)
    question = published.data["questions"][0]

    assert published.kind == "CASE"
    assert published.step_count == 2
    assert world.nerve.pk in published.structure_ids
    assert question["answer"] == "a"
    assert question["structure"]["id"] == str(world.nerve.pk)
    assert [option["id"] for option in published.data["questions"][1]["options"]] == [
        "a",
        "b",
        "c",
        "d",
    ]
    assert ContentVersion.objects.get(entity_id=case.pk).entity_type == "CASE"

    listed = bare_client.get(f"{CASES}/").json()["results"]
    detail = bare_client.get(f"{CASES}/caso-ficticio/").json()
    assert [item["slug"] for item in listed] == ["caso-ficticio"]
    assert detail["presentation"]["es"].startswith("[FICTICIO] Paciente ficticio")
    assert detail["questions"][0]["options"][0] == {
        "id": "a",
        "text": {"es": "[FICTICIO] El nervio de ejemplo", "en": ""},
    }
    assert "answer" not in detail["questions"][0]
    assert "explanation" not in detail["questions"][0]
    assert "Explicación" not in str(detail)
    assert bare_client.get(f"{CASES}/no-existe/").status_code == 404


def test_solving_a_case_reveals_each_answer_with_its_explanation(case, client, world, student):
    started = client.post(ATTEMPTS, {"case": "caso-ficticio"}, format="json")

    assert started.status_code == 201
    body = started.json()
    assert body["case"]["slug"] == "caso-ficticio"
    assert body["case"]["presentation"]["es"].startswith("[FICTICIO] Paciente")
    assert body["mode"] == "PRACTICE"
    assert [item["kind"] for item in body["items"]] == ["CLINICAL", "CLINICAL"]
    assert body["items"][0]["feedback"] is None
    assert body["items"][0]["academic_status"] == "NOT_APPLICABLE"

    attempt_id = body["id"]
    answer = client.put(f"{ATTEMPTS}{attempt_id}/items/0/answer/", {"option": "a"}, format="json")
    wrong = client.put(f"{ATTEMPTS}{attempt_id}/items/1/answer/", {"option": "a"}, format="json")

    feedback = answer.json()["feedback"]
    assert feedback["is_correct"] is True
    assert (
        feedback["explanation"]["es"] == "[FICTICIO] El nervio de ejemplo inerva el músculo débil."
    )
    assert feedback["structures"][0]["id"] == str(world.nerve.pk)
    assert feedback["sources"][0]["locator"] == "pp. 1-2"
    assert wrong.json()["feedback"]["correct_options"] == ["d"]
    assert StructureMastery.objects.get(user=student, structure=world.nerve).times_correct == 1
    history = client.get(ATTEMPTS).json()["results"]
    assert history[0]["case"]["slug"] == "caso-ficticio"


def test_cases_are_only_solved_from_published_cases(case, client) -> None:
    assert client.post(ATTEMPTS, {"case": "no-existe"}, format="json").status_code == 404
    practice = client.post(
        ATTEMPTS, {"practice": {"kinds": ["CLINICAL"], "fictitious": True}}, format="json"
    )
    assert practice.status_code == 400
    assert practice.json()["errors"]["practice"]["kinds"] == [
        "Los casos clínicos se resuelven desde su propia página."
    ]
    two = client.post(ATTEMPTS, {"case": "caso-ficticio", "assessment": "otra"}, format="json")
    assert two.status_code == 400
    assert not Attempt.objects.exists()


def test_editors_write_cases_in_the_admin(case, editor) -> None:
    admin = Client()
    admin.force_login(editor)

    assert admin.get("/admin/learning/clinicalcase/").status_code == 200
    assert admin.get(f"/admin/learning/clinicalcase/{case.pk}/change/").status_code == 200
    assert admin.get("/admin/learning/clinicalcase/add/").status_code == 200
