"""Configuración de desarrollo local (nativo o Docker Compose).

Proporciona valores por defecto cómodos para desarrollar. Nunca usar en producción.
"""

from .base import *
from .base import (
    ALLOWED_HOSTS,
    AUTH_REFRESH_COOKIE,
    CORS_ALLOWED_ORIGINS,
    DATABASES,
    REST_FRAMEWORK,
    SECRET_KEY,
    env,
)

DEV_DATABASE_PASSWORD = "anatomy_lab_dev_password"  # Igual que en docker-compose.yml.

DEBUG = env.bool("DJANGO_DEBUG", default=True)

# Clave exclusiva de desarrollo. production.py rechaza cualquier clave con este prefijo.
SECRET_KEY = SECRET_KEY or "dev-only-insecure-secret-key-change-me-0123456789abcdef"

# "backend" es el nombre del servicio en Docker Compose (healthchecks y proxy de Vite).
ALLOWED_HOSTS = ALLOWED_HOSTS or ["localhost", "127.0.0.1", "[::1]", "backend"]

DATABASES["default"]["PASSWORD"] = env("POSTGRES_PASSWORD", default=DEV_DATABASE_PASSWORD)

API_DOCS_ENABLED = env.bool("API_DOCS_ENABLED", default=True)

# En desarrollo se sirve por HTTP: la cookie del refresh token no puede ser Secure.
AUTH_REFRESH_COOKIE = {
    **AUTH_REFRESH_COOKIE,
    "SECURE": env.bool("AUTH_REFRESH_COOKIE_SECURE", default=False),
}

CORS_ALLOWED_ORIGINS = CORS_ALLOWED_ORIGINS or [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
]

# Peticiones de cuenta (registro, inicio de sesión, enlaces de correo): 30 por minuto en
# desarrollo frente a las 10 de producción. Las pruebas E2E y el trabajo manual las repiten
# desde la misma IP, y dos ejecuciones seguidas de las E2E superarían el límite de producción.
REST_FRAMEWORK = {
    **REST_FRAMEWORK,
    "DEFAULT_THROTTLE_RATES": {
        **REST_FRAMEWORK["DEFAULT_THROTTLE_RATES"],
        "auth": env("THROTTLE_RATE_AUTH", default="30/minute"),
    },
}

# Los correos se guardan como archivos en EMAIL_FILE_PATH (por defecto apps/backend/tmp/emails):
# se abren con cualquier editor y las pruebas E2E los leen para seguir los enlaces.
EMAIL_BACKEND = env("EMAIL_BACKEND", default="django.core.mail.backends.filebased.EmailBackend")

# Permite publicar datos ficticios en local (comando seed_fictitious_content).
ANATOMY_ALLOW_FICTITIOUS_CONTENT = env.bool("ANATOMY_ALLOW_FICTITIOUS_CONTENT", default=True)
# La web sirve en /dev-assets/ el modelo geométrico ficticio (solo desarrollo y pruebas;
# no forma parte del build). Un valor vacío heredado de un .env antiguo cuenta como ausente.
ANATOMY_ASSETS_BASE_URL = env("ANATOMY_ASSETS_BASE_URL", default="") or "/dev-assets"

# Planes y pagos (ADR 0049): en desarrollo, el proveedor SIMULADO (no cobra ni pide datos de
# pago) con el cobro activado para recorrer el flujo completo.
BILLING_ENABLED = env.bool("BILLING_ENABLED", default=True)
BILLING_PROVIDER = env("BILLING_PROVIDER", default="simulated")
BILLING_SIMULATED_ALLOWED = True
