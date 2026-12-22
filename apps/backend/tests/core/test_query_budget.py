"""Presupuesto de consultas SQL de los endpoints más usados (Fase 10, rendimiento).

Medido el 22-12-2026 con los datos FICTICIOS: los endpoints públicos hacen de 0 a 4 consultas y
los del curso de 10 a 20, y ninguno crece con el número de resultados, módulos o elementos (sin
consultas N+1). Los presupuestos dejan un margen pequeño sobre lo medido; una consulta por
resultado o por elemento los supera enseguida.
"""

from io import StringIO

import pytest
from django.core.management import call_command
from django.db import connection
from django.test.utils import CaptureQueriesContext
from rest_framework.test import APIClient

from apps.institutions.models import Course, CourseItem, CourseModule
from tests.conftest import TEST_PASSWORD, login

pytestmark = pytest.mark.django_db


def queries(client: APIClient, url: str) -> int:
    with CaptureQueriesContext(connection) as context:
        response = client.get(url)
    assert response.status_code == 200, (url, response.status_code)
    return len(context.captured_queries)


@pytest.fixture
def content() -> None:
    call_command("seed_fictitious_content", stdout=StringIO())


# --- API pública --------------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("url", "budget"),
    [
        ("/api/v1/anatomy/structures/", 3),
        ("/api/v1/anatomy/regions/", 4),
        ("/api/v1/anatomy/systems/", 3),
        ("/api/v1/anatomy/terms/", 3),
        ("/api/v1/anatomy/assets/", 4),
        ("/api/v1/learning/items/", 3),
        ("/api/v1/references/sources/", 3),
        ("/api/v1/billing/plans/", 2),
        ("/api/v1/health/", 2),
    ],
)
def test_public_endpoints_stay_within_their_query_budget(
    bare_client: APIClient, content: None, url: str, budget: int
) -> None:
    assert queries(bare_client, url) <= budget


def test_a_structure_its_relations_and_its_assets_stay_within_budget(
    bare_client: APIClient, content: None
) -> None:
    structure = bare_client.get("/api/v1/anatomy/structures/").json()["results"][0]["id"]
    base = f"/api/v1/anatomy/structures/{structure}/"
    assert queries(bare_client, base) <= 4
    assert queries(bare_client, f"{base}relations/") <= 4
    assert queries(bare_client, f"{base}assets/") <= 5


@pytest.mark.parametrize("url", ["/api/v1/anatomy/structures/", "/api/v1/learning/items/"])
def test_listing_more_results_costs_no_more_queries(
    bare_client: APIClient, content: None, url: str
) -> None:
    assert queries(bare_client, f"{url}?page_size=100") == queries(
        bare_client, f"{url}?page_size=1"
    )


# --- Cursos (Fase 8) ----------------------------------------------------------------------------


def client_for(email: str) -> APIClient:
    client = APIClient(headers={"X-Requested-With": "XMLHttpRequest"})
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {login(client, email).json()['access']}")
    return client


def duplicate_modules(course: Course) -> None:
    """Duplica los módulos del curso con sus actividades (una evaluación es de un solo elemento)."""
    for module in list(CourseModule.objects.filter(course=course)):
        items = list(
            CourseItem.objects.filter(module=module, assessment__isnull=True).prefetch_related(
                "groups"
            )
        )
        module.pk = None
        module._state.adding = True
        module.title = f"{module.title} (copia)"
        module.save()
        for item in items:
            groups = list(item.groups.all())
            item.pk = None
            item._state.adding = True
            item.module = module
            item.save()
            item.groups.set(groups)


def test_course_endpoints_do_not_grow_with_the_course(content: None) -> None:
    call_command("seed_fictitious_institution", password=TEST_PASSWORD, stdout=StringIO())
    student = client_for("estudiante.universidad@example.com")
    teacher = client_for("docente.universidad@example.com")
    course = Course.objects.get(pk=student.get("/api/v1/courses/").json()[0]["id"])
    base = f"/api/v1/courses/{course.pk}/"
    cases = [
        ("estudiante", student, base, 22),
        ("estudiante", student, f"{base}progress/", 14),
        ("estudiante", student, "/api/v1/progress/dashboard/", 14),
        ("docente", teacher, base, 20),
        ("docente", teacher, f"{base}statistics/", 17),
        ("docente", teacher, f"{base}gradebook/", 12),
        ("docente", teacher, f"{base}students/", 9),
    ]
    before = [queries(client, url) for _, client, url, _ in cases]

    items = CourseItem.objects.filter(module__course=course).count()
    duplicate_modules(course)
    duplicate_modules(course)
    assert CourseItem.objects.filter(module__course=course).count() > 2 * items

    for (who, client, url, budget), count in zip(cases, before, strict=True):
        after = queries(client, url)
        assert after == count, f"{who} {url}: {count} → {after} consultas al crecer el curso"
        assert after <= budget, f"{who} {url}: {after} consultas (presupuesto {budget})"
