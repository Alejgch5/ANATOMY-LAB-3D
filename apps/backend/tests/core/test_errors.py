"""Formato uniforme de errores {code, detail, errors?} en toda la API."""

import pytest
from django.test import Client, override_settings
from django.urls import path
from rest_framework.permissions import AllowAny
from rest_framework.test import APIClient
from rest_framework.views import APIView

from apps.core.pagination import StandardPagination
from config.urls import urlpatterns as project_urlpatterns

pytestmark = pytest.mark.django_db


class ExplodingView(APIView):
    permission_classes = (AllowAny,)

    def get(self, request):
        raise RuntimeError("fallo interno ficticio")


urlpatterns = [
    *project_urlpatterns,
    path("api/v1/__test__/boom/", ExplodingView.as_view()),
]
handler500 = "apps.core.views.server_error"
handler404 = "apps.core.views.page_not_found"


def test_unknown_api_route_returns_json_404(bare_client: APIClient) -> None:
    response = bare_client.get("/api/v1/no-existe/")

    assert response.status_code == 404
    assert response["Content-Type"] == "application/json"
    assert response.json()["code"] == "not_found"


def test_unknown_non_api_route_returns_html_404(bare_client: APIClient) -> None:
    response = bare_client.get("/no-existe/")

    assert response.status_code == 404
    assert response["Content-Type"].startswith("text/html")


def test_method_not_allowed_uses_error_format(bare_client: APIClient) -> None:
    response = bare_client.delete("/api/v1/health/")

    assert response.status_code == 405
    assert response.json()["code"] == "method_not_allowed"
    assert response.json()["detail"]


@override_settings(ROOT_URLCONF=__name__)
def test_unhandled_exception_returns_json_500_without_details() -> None:
    client = Client(raise_request_exception=False)
    response = client.get("/api/v1/__test__/boom/")

    assert response.status_code == 500
    assert response.json() == {"code": "server_error", "detail": "Se produjo un error inesperado."}


def test_pagination_limits_page_size() -> None:
    paginator = StandardPagination()
    assert paginator.page_size == 20
    assert paginator.max_page_size == 100
    assert paginator.page_size_query_param == "page_size"
