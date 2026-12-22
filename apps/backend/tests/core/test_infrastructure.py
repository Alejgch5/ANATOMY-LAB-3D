"""Celery, OpenAPI, administración y configuración de producción."""

import os
import subprocess
import sys
from pathlib import Path

import pytest
from django.core.management import call_command
from django.test import Client

from apps.accounts.models import User
from apps.core.tasks import ping

BACKEND_DIR = Path(__file__).resolve().parents[2]


def test_suite_runs_with_test_settings() -> None:
    # Protege la caché y la cola de desarrollo: la suite nunca debe usar otros ajustes,
    # aunque DJANGO_SETTINGS_MODULE apunte a desarrollo (como ocurre en Docker).
    from django.conf import settings

    assert settings.SETTINGS_MODULE == "config.settings.test"


def test_celery_ping_task_runs() -> None:
    assert ping.delay().get(timeout=5) == "pong"


@pytest.mark.django_db
def test_openapi_schema_is_valid_and_complete(tmp_path: Path) -> None:
    output = tmp_path / "schema.yaml"
    call_command("spectacular", "--validate", "--fail-on-warn", "--file", str(output))

    schema = output.read_text(encoding="utf-8")
    for route in (
        "/api/v1/health/",
        "/api/v1/auth/register/",
        "/api/v1/auth/login/",
        "/api/v1/auth/refresh/",
        "/api/v1/auth/logout/",
        "/api/v1/users/me/",
        "/api/v1/anatomy/systems/",
        "/api/v1/anatomy/regions/",
        "/api/v1/anatomy/disciplines/",
        "/api/v1/anatomy/relationship-types/",
        "/api/v1/anatomy/structures/",
        "/api/v1/anatomy/structures/{id}/",
        "/api/v1/anatomy/structures/{id}/relations/",
        "/api/v1/anatomy/structures/{id}/assets/",
        "/api/v1/anatomy/assets/",
        "/api/v1/anatomy/assets/{id}/manifest/",
        "/api/v1/anatomy/variants/",
        "/api/v1/anatomy/reports/",
    ):
        assert f"{route}:" in schema


@pytest.mark.django_db
def test_swagger_ui_is_served_when_docs_are_enabled(bare_client) -> None:
    assert bare_client.get("/api/v1/docs/").status_code == 200
    assert bare_client.get("/api/v1/schema/").status_code == 200


@pytest.mark.django_db
def test_admin_user_pages_render(superuser: User, student: User) -> None:
    client = Client()
    client.force_login(superuser)

    assert client.get("/admin/accounts/user/").status_code == 200
    assert client.get("/admin/accounts/user/add/").status_code == 200
    assert client.get(f"/admin/accounts/user/{student.pk}/change/").status_code == 200
    assert client.get("/admin/accounts/role/").status_code == 200


def run_production_check(**env_overrides: str) -> subprocess.CompletedProcess[str]:
    env = {
        key: value
        for key, value in os.environ.items()
        if not key.startswith(
            (
                "DJANGO_",
                "POSTGRES_",
                "WEB_APP_URL",
                "EMAIL_",
                "RESEND_",
                "DEFAULT_FROM_EMAIL",
                "BILLING_",
            )
        )
    }
    env.update(
        {
            "DJANGO_SETTINGS_MODULE": "config.settings.production",
            "DJANGO_ENV_FILE": str(BACKEND_DIR / "no-existe.env"),
            **env_overrides,
        }
    )
    return subprocess.run(
        [sys.executable, "manage.py", "check", "--deploy", "--fail-level", "ERROR"],
        cwd=BACKEND_DIR,
        env=env,
        capture_output=True,
        text=True,
        check=False,
    )


def test_production_settings_refuse_insecure_secret_key() -> None:
    result = run_production_check(
        DJANGO_SECRET_KEY="dev-only-insecure-secret-key-change-me-0123456789abcdef",
        DJANGO_ALLOWED_HOSTS="anatomylab.example.com",
    )
    assert result.returncode != 0
    assert "DJANGO_SECRET_KEY" in result.stderr


def test_production_settings_require_allowed_hosts() -> None:
    result = run_production_check(DJANGO_SECRET_KEY="x7" * 30)
    assert result.returncode != 0
    assert "DJANGO_ALLOWED_HOSTS" in result.stderr


@pytest.mark.parametrize("web_app_url", [None, "http://anatomylab.example.com"])
def test_production_settings_require_an_https_web_app_url(web_app_url: str | None) -> None:
    variables = {
        "DJANGO_SECRET_KEY": "k9Qz-ficticia-solo-para-la-prueba-" + "Wm3xP8rT2vLc7nYb5Hs4",
        "DJANGO_ALLOWED_HOSTS": "anatomylab.example.com",
    }
    if web_app_url:
        variables["WEB_APP_URL"] = web_app_url
    result = run_production_check(**variables)
    assert result.returncode != 0
    assert "WEB_APP_URL" in result.stderr


def test_production_settings_require_an_explicit_number_of_proxies() -> None:
    # Sin él, DRF tomaría la IP del cliente de X-Forwarded-For tal como llega.
    result = run_production_check(
        DJANGO_SECRET_KEY="k9Qz-ficticia-solo-para-la-prueba-" + "Wm3xP8rT2vLc7nYb5Hs4",
        DJANGO_ALLOWED_HOSTS="anatomylab.example.com",
        WEB_APP_URL="https://anatomylab.example.com",
    )
    assert result.returncode != 0
    assert "DJANGO_NUM_PROXIES" in result.stderr


CONFIGURED = {
    "DJANGO_SECRET_KEY": "k9Qz-ficticia-solo-para-la-prueba-" + "Wm3xP8rT2vLc7nYb5Hs4",
    "DJANGO_ALLOWED_HOSTS": "anatomylab.example.com",
    "WEB_APP_URL": "https://anatomylab.example.com",
    "DJANGO_NUM_PROXIES": "1",
    "RESEND_API_KEY": "re_clave_ficticia_de_prueba",
    "DEFAULT_FROM_EMAIL": "ANATOMY LAB 3D <no-reply@anatomylab.example.com>",
}


@pytest.mark.parametrize("num_proxies", ["0", "1"])
def test_production_settings_pass_deploy_checks_when_configured(num_proxies: str) -> None:
    result = run_production_check(**{**CONFIGURED, "DJANGO_NUM_PROXIES": num_proxies})
    assert result.returncode == 0, result.stderr


def test_production_sends_with_resend_and_needs_its_key() -> None:
    # Decisión del 13-12-2026: Resend en producción, con la clave como secreto del entorno.
    result = run_production_check(**{**CONFIGURED, "RESEND_API_KEY": ""})
    assert result.returncode != 0
    assert "RESEND_API_KEY" in result.stderr
    smtp = {
        **CONFIGURED,
        "RESEND_API_KEY": "",
        "EMAIL_BACKEND": "django.core.mail.backends.smtp.EmailBackend",
    }
    assert run_production_check(**smtp).returncode == 0  # el proveedor sigue desacoplado


@pytest.mark.parametrize(
    "sender", ["ANATOMY LAB 3D <anatomylab3d@gmail.com>", "no-reply@localhost", "sin-arroba"]
)
def test_production_needs_a_sender_on_an_own_verified_domain(sender: str) -> None:
    result = run_production_check(**{**CONFIGURED, "DEFAULT_FROM_EMAIL": sender})
    assert result.returncode != 0
    assert "DEFAULT_FROM_EMAIL" in result.stderr


@pytest.mark.parametrize(
    ("billing", "message"),
    [
        ({"BILLING_PROVIDER": "simulated"}, "simulado"),
        ({"BILLING_PROVIDER": "simulated", "BILLING_ENABLED": "true"}, "simulado"),
        ({"BILLING_ENABLED": "true"}, "BILLING_ENABLED"),
        ({"BILLING_ENABLED": "true", "BILLING_PROVIDER": "inventado"}, "BILLING_ENABLED"),
    ],
)
def test_production_refuses_simulated_payments_and_charging_without_a_real_provider(
    billing: dict[str, str], message: str
) -> None:
    # ADR 0049: el pago simulado no existe en producción y, sin un adaptador real, no se cobra.
    result = run_production_check(**{**CONFIGURED, **billing})
    assert result.returncode != 0
    assert message in result.stderr
