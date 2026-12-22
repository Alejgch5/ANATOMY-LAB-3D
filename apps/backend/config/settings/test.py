"""Configuración para la suite de pruebas (pytest).

Usa PostgreSQL y Redis reales (los mismos servicios de desarrollo) para que las
pruebas reflejen el comportamiento de producción. La base de datos de pruebas se
crea y destruye automáticamente; la caché usa una base de datos de Redis aparte.
"""

from .base import *
from .base import AUTH_REFRESH_COOKIE, CACHES, DATABASES, env

DEBUG = False
SECRET_KEY = "test-only-secret-key-not-for-production-use-0123456789abcdef"
ALLOWED_HOSTS = ["testserver", "localhost", "127.0.0.1"]
API_DOCS_ENABLED = True

DATABASES["default"]["PASSWORD"] = env("POSTGRES_PASSWORD", default="anatomy_lab_dev_password")

# Hash rápido solo para pruebas (Argon2 es deliberadamente lento).
PASSWORD_HASHERS = ["django.contrib.auth.hashers.MD5PasswordHasher"]

# Base de datos 15 de Redis para no mezclar claves con las de desarrollo.
CACHES = {
    "default": {
        **CACHES["default"],
        "LOCATION": env("TEST_REDIS_URL", default="redis://localhost:6379/15"),
        "KEY_PREFIX": "alab-test",
    }
}

# La cookie se emite como en producción (Secure); el cliente de pruebas la acepta igual.
AUTH_REFRESH_COOKIE = {**AUTH_REFRESH_COOKIE, "SECURE": True}

CELERY_TASK_ALWAYS_EAGER = True
CELERY_TASK_EAGER_PROPAGATES = True
CELERY_BROKER_URL = "memory://"

EMAIL_BACKEND = "django.core.mail.backends.locmem.EmailBackend"

ANATOMY_ALLOW_FICTITIOUS_CONTENT = True
# Las pruebas no dependen del .env local: sin origen de activos salvo que la prueba lo fije.
ANATOMY_ASSETS_BASE_URL = ""

# Planes y pagos: las pruebas usan el proveedor simulado (ADR 0049).
BILLING_ENABLED = True
BILLING_PROVIDER = "simulated"
BILLING_SIMULATED_ALLOWED = True
BILLING_SIMULATED_WEBHOOK_SECRET = "secreto-de-pruebas"
