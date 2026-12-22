"""Demostración pública (ADR 0055): sus ajustes y la carga de sus datos."""

import os
import subprocess
import sys
from io import StringIO
from unittest import mock

import pytest
from django.core.management import CommandError, call_command
from django.core.management import call_command as real_call_command

from apps.accounts.models import User
from apps.anatomy.management.commands.seed_fictitious_content import (
    ACCOUNTS as EDITORIAL_ACCOUNTS,
)
from apps.core.management.commands import setup_demo
from apps.institutions.management.commands.seed_fictitious_institution import (
    ACCOUNTS as DEMO_ACCOUNTS,
)
from tests.core.test_infrastructure import BACKEND_DIR

DEMO_ENV = {
    "DJANGO_SECRET_KEY": "k9Qz-ficticia-solo-para-la-prueba-de-la-demo-" + "Wm3xP8rT2vLc7nYb5Hs4",
    "DJANGO_ALLOWED_HOSTS": "203-0-113-10.sslip.io",
    "WEB_APP_URL": "https://203-0-113-10.sslip.io",
    "DJANGO_NUM_PROXIES": "2",
    "DEFAULT_FROM_EMAIL": "ANATOMY LAB 3D <no-reply@example.com>",
    "BILLING_SIMULATED_WEBHOOK_SECRET": "f3a9c1e7b5d2084f6a1c3e5b7d9f0a2c4e6b8d0f",
}


def run_demo(args: list[str], **env_overrides: str) -> subprocess.CompletedProcess[str]:
    """Ejecuta ``args`` con los ajustes de la demostración y solo las variables dadas."""
    env = {
        key: value
        for key, value in os.environ.items()
        if not key.startswith(
            ("DJANGO_", "SENTRY_", "BILLING_", "WEB_APP_URL", "RESEND_", "EMAIL_", "DEFAULT_FROM")
        )
    }
    env.update(
        {
            "DJANGO_SETTINGS_MODULE": "config.settings.demo",
            "DJANGO_ENV_FILE": str(BACKEND_DIR / "no-existe.env"),
            **DEMO_ENV,
            **env_overrides,
        }
    )
    return subprocess.run(  # noqa: S603 (órdenes fijas de las propias pruebas)
        [sys.executable, *args],
        cwd=BACKEND_DIR,
        env=env,
        capture_output=True,
        text=True,
        check=False,
    )


SHOW_SETTINGS = (
    "import django, json\n"
    "django.setup()\n"
    "from django.conf import settings as s\n"
    "print(json.dumps({key: getattr(s, key) for key in ("
    "'DEMO_MODE', 'DEBUG', 'ANATOMY_ALLOW_FICTITIOUS_CONTENT', 'BILLING_ENABLED', "
    "'BILLING_PROVIDER', 'BILLING_SIMULATED_ALLOWED', 'EMAIL_BACKEND', "
    "'ACCOUNTS_REQUIRE_VERIFIED_EMAIL', 'SECURE_SSL_REDIRECT', 'SESSION_COOKIE_SECURE')}))"
)


def test_the_demo_is_production_with_the_examples_and_simulated_payments() -> None:
    import json

    result = run_demo(["-c", SHOW_SETTINGS])
    assert result.returncode == 0, result.stderr
    values = json.loads(result.stdout.strip().splitlines()[-1])
    assert values == {
        "DEMO_MODE": True,
        "DEBUG": False,
        "ANATOMY_ALLOW_FICTITIOUS_CONTENT": True,
        "BILLING_ENABLED": True,
        "BILLING_PROVIDER": "simulated",
        "BILLING_SIMULATED_ALLOWED": True,
        # Sin correo de verdad (y sin exigir la clave de Resend): se descartan.
        "EMAIL_BACKEND": "django.core.mail.backends.dummy.EmailBackend",
        "ACCOUNTS_REQUIRE_VERIFIED_EMAIL": False,
        # Lo demás, como producción.
        "SECURE_SSL_REDIRECT": True,
        "SESSION_COOKIE_SECURE": True,
    }


def test_the_demo_passes_the_deploy_checks() -> None:
    result = run_demo(["manage.py", "check", "--deploy", "--fail-level", "WARNING"])
    assert result.returncode == 0, result.stderr


@pytest.mark.parametrize("secret", ["solo-para-desarrollo-no-es-secreto", "corta"])
def test_the_demo_refuses_a_public_or_short_payment_secret(secret: str) -> None:
    # Firma los pagos simulados: con la de desarrollo cualquiera podría fabricar uno.
    result = run_demo(["-c", SHOW_SETTINGS], BILLING_SIMULATED_WEBHOOK_SECRET=secret)
    assert result.returncode != 0
    assert "BILLING_SIMULATED_WEBHOOK_SECRET" in result.stderr


def test_the_demo_keeps_the_production_safeguards() -> None:
    result = run_demo(["-c", SHOW_SETTINGS], DJANGO_SECRET_KEY="dev-only-demasiado-corta")
    assert result.returncode != 0
    assert "DJANGO_SECRET_KEY" in result.stderr


# --- Carga de los datos -------------------------------------------------------------------------


def test_setup_demo_refuses_to_run_outside_the_demo(db) -> None:
    with pytest.raises(CommandError, match=r"config\.settings\.demo"):
        call_command("setup_demo", password="Clave-Ficticia-Larga-2026", stdout=StringIO())


@pytest.fixture
def demo_settings(settings):
    settings.DEMO_MODE = True
    settings.ANATOMY_ALLOW_FICTITIOUS_CONTENT = True
    return settings


@pytest.fixture
def imports_called():
    """Las importaciones reales tardan minutos y tienen sus propias pruebas: se registran."""
    called: list[tuple[str, dict]] = []

    def fake(name, *args, **kwargs):
        if name in setup_demo.IMPORTS:
            called.append((name, {k: kwargs[k] for k in ("editor", "verifier", "approver")}))
            return None
        return real_call_command(name, *args, **kwargs)

    with mock.patch.object(setup_demo, "call_command", side_effect=fake):
        yield called


def test_setup_demo_loads_everything_and_does_not_hand_out_editorial_access(
    db, demo_settings, imports_called
) -> None:
    output = StringIO()
    call_command(
        "setup_demo",
        password="Demo-Ficticia-2026",
        owner_password="Responsable-Ficticio-2026",
        stdout=output,
    )

    editor, verifier, approver = (email for email, _name, _role in EDITORIAL_ACCOUNTS)
    assert [name for name, _ in imports_called] == list(setup_demo.IMPORTS)
    assert all(
        kwargs == {"editor": editor, "verifier": verifier, "approver": approver}
        for _, kwargs in imports_called
    )
    for email, _name, _role in DEMO_ACCOUNTS:
        assert User.objects.get(email=email).check_password("Demo-Ficticia-2026")
    for email, _name, _role in EDITORIAL_ACCOUNTS:
        assert not User.objects.get(email=email).has_usable_password()
    owner = User.objects.get(email="responsable.demo@example.com")
    assert owner.is_superuser
    assert owner.check_password("Responsable-Ficticio-2026")
    # Ninguna contraseña en la salida (la de las cuentas editoriales tampoco).
    assert "contraseña:" not in output.getvalue()
    assert "Demo-Ficticia-2026" not in output.getvalue()


def test_setup_demo_can_run_again_and_updates_the_passwords(
    db, demo_settings, imports_called
) -> None:
    call_command("setup_demo", password="Demo-Ficticia-2026", stdout=StringIO())
    call_command(
        "setup_demo",
        password="Otra-Demo-Ficticia-2026",
        owner_password="Responsable-Ficticio-2026",
        stdout=StringIO(),
    )
    call_command(
        "setup_demo",
        password="Otra-Demo-Ficticia-2026",
        owner_password="Nueva-Responsable-2026",
        stdout=StringIO(),
    )

    for email, _name, _role in DEMO_ACCOUNTS:
        assert User.objects.get(email=email).check_password("Otra-Demo-Ficticia-2026")
    assert User.objects.filter(email="responsable.demo@example.com").count() == 1
    assert User.objects.get(email="responsable.demo@example.com").check_password(
        "Nueva-Responsable-2026"
    )
    assert len(imports_called) == 3 * len(setup_demo.IMPORTS)


def test_setup_demo_takes_the_passwords_from_the_environment(
    db, demo_settings, imports_called, monkeypatch
) -> None:
    # El instalador las deja en el .env del servidor: no pasan por la línea de órdenes.
    monkeypatch.setenv("DEMO_PASSWORD", "Demo-Desde-El-Entorno-2026")
    monkeypatch.setenv("DEMO_OWNER_PASSWORD", "Responsable-Del-Entorno-2026")
    call_command("setup_demo", stdout=StringIO())

    for email, _name, _role in DEMO_ACCOUNTS:
        assert User.objects.get(email=email).check_password("Demo-Desde-El-Entorno-2026")
    assert User.objects.get(email="responsable.demo@example.com").check_password(
        "Responsable-Del-Entorno-2026"
    )


def test_setup_demo_needs_a_password(db, demo_settings, monkeypatch) -> None:
    monkeypatch.delenv("DEMO_PASSWORD", raising=False)
    with pytest.raises(CommandError, match="DEMO_PASSWORD"):
        call_command("setup_demo", stdout=StringIO())
