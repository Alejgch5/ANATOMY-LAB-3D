"""Biblioteca: glosario de la terminología publicada y bibliografía citada (Fase 5).

Todo el contenido es FICTICIO.
"""

import pytest
from rest_framework.test import APIClient

from apps.anatomy.choices import NameLanguage, NameType
from apps.anatomy.models import PublishedTerm, StructureName
from apps.anatomy.services.editorial import apply_transition
from apps.core.editorial import EditorialAction
from apps.references.models import PublishedCitation
from tests.anatomy.factories import make_source, make_structure, publish

from .factories import make_lesson, make_world

pytestmark = pytest.mark.django_db


@pytest.fixture
def muscle(editor, reviewer):
    structure = make_structure("Músculo del glosario")
    StructureName.objects.create(
        structure=structure,
        language=NameLanguage.ES,
        name_type=NameType.SYNONYM,
        text="[FICTICIO] Ábaco sinónimo",
    )
    return publish(structure, editor, reviewer)


def texts(response) -> list[str]:
    return [entry["text"] for entry in response.json()["results"]]


def test_the_glossary_lists_published_terms_by_letter(muscle) -> None:
    client = APIClient()

    by_m = client.get("/api/v1/anatomy/terms/", {"letter": "m"}).json()["results"]
    assert [entry["text"] for entry in by_m] == [
        "[FICTITIOUS] Músculo del glosario",
        "[FICTICIO] Músculo del glosario",
    ]
    entry = by_m[1]
    assert entry["language"] == "es"
    assert entry["type"] == "PREFERRED"
    assert entry["structure"]["id"] == str(muscle.pk)
    assert entry["structure"]["name"]["es"] == "[FICTICIO] Músculo del glosario"
    assert entry["is_fictitious"] is True
    # La etiqueta [FICTICIO] no cuenta para el orden: «Ábaco» va en la «a», sin tilde.
    assert texts(client.get("/api/v1/anatomy/terms/", {"letter": "a"})) == [
        "[FICTICIO] Ábaco sinónimo"
    ]


def test_the_glossary_filters_by_language_type_and_text(muscle) -> None:
    client = APIClient()
    url = "/api/v1/anatomy/terms/"

    assert len(texts(client.get(url, {"language": "en"}))) == 1
    assert texts(client.get(url, {"type": "SYNONYM"})) == ["[FICTICIO] Ábaco sinónimo"]
    assert texts(client.get(url, {"search": "ABACO"})) == ["[FICTICIO] Ábaco sinónimo"]


def test_the_glossary_index_counts_terms_per_letter(muscle) -> None:
    client = APIClient()

    assert client.get("/api/v1/anatomy/terms/index/").json() == [
        {"letter": "a", "count": 1},
        {"letter": "m", "count": 2},
    ]
    assert client.get("/api/v1/anatomy/terms/index/", {"language": "en"}).json() == [
        {"letter": "m", "count": 1}
    ]


def test_withdrawn_structures_leave_the_glossary_and_the_bibliography(muscle, reviewer) -> None:
    assert PublishedTerm.objects.filter(structure=muscle).count() == 3
    assert PublishedCitation.objects.filter(entity_id=muscle.pk).count() == 1

    apply_transition(muscle, EditorialAction.DEPRECATE, reviewer, "[FICTICIO] Motivo")

    assert not PublishedTerm.objects.filter(structure=muscle).exists()
    assert not PublishedCitation.objects.filter(entity_id=muscle.pk).exists()


def test_the_bibliography_lists_only_sources_cited_by_published_content(editor, reviewer) -> None:
    world = make_world(editor, reviewer)
    lesson = publish(make_lesson(world, slug="leccion-citada"), editor, reviewer)
    make_source(title="[FICTICIO] Fuente sin citar")
    client = APIClient()

    body = client.get("/api/v1/references/sources/").json()

    titles = [entry["title"] for entry in body["results"]]
    assert "[FICTICIO] Fuente sin citar" not in titles
    lesson_source = next(e for e in body["results"] if e["id"] == str(world.source.pk))
    assert lesson_source["activity_count"] == 1
    assert lesson_source["structure_count"] == 0
    assert lesson_source["citation"]
    assert body["count"] == 5  # las 4 estructuras del mundo y la de la lección

    detail = client.get(f"/api/v1/references/sources/{world.source.pk}/").json()
    assert detail["cited_by"]["activities"] == [
        {
            "kind": "LESSON",
            "slug": "leccion-citada",
            "title": {"es": lesson.title_es, "en": lesson.title_en},
        }
    ]
    structure_source = next(e for e in body["results"] if e["structure_count"] == 1)
    cited = client.get(f"/api/v1/references/sources/{structure_source['id']}/").json()
    assert len(cited["cited_by"]["structures"]) == 1

    uncited = make_source(title="[FICTICIO] Otra sin citar")
    assert client.get(f"/api/v1/references/sources/{uncited.pk}/").status_code == 404
    assert client.get("/api/v1/references/sources/", {"search": "sin citar"}).json()["count"] == 0
