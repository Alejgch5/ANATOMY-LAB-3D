"""Fixtures compartidas.

Todos los datos de prueba son FICTICIOS: los correos usan el dominio reservado
example.com (RFC 2606) y no representan personas ni contenido anatómico real.
"""

from collections.abc import Iterator

import pytest
from django.core.cache import cache
from rest_framework.test import APIClient

from apps.accounts.models import User
from apps.accounts.roles import RoleCode
from apps.accounts.services import assign_role, register_user

TEST_PASSWORD = "Ficticia-Segura-2026!"  # Contraseña ficticia de pruebas.


@pytest.fixture(autouse=True)
def _clean_cache() -> Iterator[None]:
    """Aísla los contadores de limitación de peticiones entre pruebas."""
    cache.clear()
    yield
    cache.clear()


@pytest.fixture
def api_client() -> APIClient:
    """Cliente que envía la cabecera anti-CSRF, como el frontend real."""
    return APIClient(headers={"X-Requested-With": "XMLHttpRequest"})


@pytest.fixture
def bare_client() -> APIClient:
    """Cliente sin cabeceras adicionales."""
    return APIClient()


@pytest.fixture
def password() -> str:
    return TEST_PASSWORD


@pytest.fixture
def student(db: None) -> User:
    return register_user(
        email="estudiante.ficticia@example.com",
        password=TEST_PASSWORD,
        first_name="Ana",
        last_name="Prueba",
    )


@pytest.fixture
def editor(db: None) -> User:
    user = register_user(
        email="editor.ficticio@example.com",
        password=TEST_PASSWORD,
        first_name="Eduardo",
        last_name="Prueba",
    )
    assign_role(user, RoleCode.ANATOMY_EDITOR)
    return user


@pytest.fixture
def reviewer(db: None) -> User:
    """Segundo editor: el principio de cuatro ojos exige otra persona para revisar."""
    user = register_user(
        email="revisora.ficticia@example.com",
        password=TEST_PASSWORD,
        first_name="Rosa",
        last_name="Prueba",
    )
    assign_role(user, RoleCode.ANATOMY_EDITOR)
    return user


@pytest.fixture
def superuser(db: None) -> User:
    return User.objects.create_superuser(
        email="admin.ficticio@example.com",
        password=TEST_PASSWORD,
        first_name="Admin",
        last_name="Prueba",
    )


def login(client: APIClient, email: str, password: str = TEST_PASSWORD):
    return client.post("/api/v1/auth/login/", {"email": email, "password": password})
