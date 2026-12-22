"""Configuración de producción.

Exige que los secretos y hosts lleguen por variables de entorno y activa las
protecciones HTTPS. Validar con: ``python manage.py check --deploy``.
"""

import copy
from email.utils import parseaddr

from django.core.exceptions import ImproperlyConfigured

from apps.core.observability import init_error_tracking

from .base import *
from .base import (
    ALLOWED_HOSTS,
    APP_VERSION,
    AUTH_REFRESH_COOKIE,
    DEFAULT_FROM_EMAIL,
    LOGGING,
    MIDDLEWARE,
    PRODUCTION_STORAGES,
    REST_FRAMEWORK,
    SECRET_KEY,
    env,
)

DEBUG = False

_INSECURE_KEY_PREFIXES = ("dev-only", "test-only", "django-insecure", "change-me")
if len(SECRET_KEY) < 50 or SECRET_KEY.startswith(_INSECURE_KEY_PREFIXES):
    raise ImproperlyConfigured(
        "DJANGO_SECRET_KEY debe definirse en producción con al menos 50 caracteres aleatorios."
    )
if not ALLOWED_HOSTS:
    raise ImproperlyConfigured("DJANGO_ALLOWED_HOSTS debe definirse en producción.")
if not env("WEB_APP_URL", default="").startswith("https://"):
    raise ImproperlyConfigured(
        "WEB_APP_URL debe definirse en producción con el origen HTTPS de la web: los enlaces "
        "de los correos llevan a ella."
    )
# Sin un número explícito de proxies de confianza, DRF toma la IP del cliente de la cabecera
# X-Forwarded-For tal como llega, y cualquiera podría esquivar los límites de peticiones (por
# ejemplo, el de inicio de sesión) cambiándola en cada intento.
if REST_FRAMEWORK["NUM_PROXIES"] is None:
    raise ImproperlyConfigured(
        "DJANGO_NUM_PROXIES debe definirse en producción con el número de proxies inversos de "
        "confianza delante de Django (0 si no hay ninguno): de él depende la IP del cliente "
        "que usan los límites de peticiones."
    )

# --- Correo (Resend, decisión del 13-12-2026) ----------------------------------------------
RESEND_BACKEND = "apps.core.mail.ResendEmailBackend"
EMAIL_BACKEND = env("EMAIL_BACKEND", default=RESEND_BACKEND)
if EMAIL_BACKEND == RESEND_BACKEND and not env("RESEND_API_KEY", default=""):
    raise ImproperlyConfigured(
        "RESEND_API_KEY debe definirse en producción (secreto del entorno, nunca en el "
        "repositorio) para enviar los correos de la cuenta con Resend."
    )
# El remitente debe ser de un dominio propio verificado en el proveedor: un buzón gratuito
# (gmail.com...) no se puede verificar y los proveedores rechazan o marcan esos envíos.
FREE_MAIL_DOMAINS = frozenset(
    {
        "gmail.com",
        "googlemail.com",
        "hotmail.com",
        "hotmail.es",
        "outlook.com",
        "outlook.es",
        "live.com",
        "msn.com",
        "yahoo.com",
        "yahoo.es",
        "icloud.com",
        "me.com",
        "aol.com",
        "gmx.com",
        "proton.me",
        "protonmail.com",
    }
)
_sender_domain = parseaddr(DEFAULT_FROM_EMAIL)[1].rpartition("@")[2].lower()
if not _sender_domain or "." not in _sender_domain or _sender_domain in FREE_MAIL_DOMAINS:
    raise ImproperlyConfigured(
        "DEFAULT_FROM_EMAIL debe usar un dominio propio verificado en el proveedor de correo "
        f"(ahora: «{_sender_domain or DEFAULT_FROM_EMAIL}»), p. ej. "
        "«ANATOMY LAB 3D <no-reply@tu-dominio>»."
    )
# Con usuarios reales, guardar el progreso y reportar exigen el correo confirmado.
ACCOUNTS_REQUIRE_VERIFIED_EMAIL = env.bool("ACCOUNTS_REQUIRE_VERIFIED_EMAIL", default=True)

# --- HTTPS y cookies ----------------------------------------------------------------
SECURE_SSL_REDIRECT = env.bool("DJANGO_SECURE_SSL_REDIRECT", default=True)
SECURE_HSTS_SECONDS = env.int("DJANGO_SECURE_HSTS_SECONDS", default=60 * 60 * 24 * 365)
SECURE_HSTS_INCLUDE_SUBDOMAINS = env.bool("DJANGO_SECURE_HSTS_INCLUDE_SUBDOMAINS", default=True)
# La precarga HSTS es difícil de revertir: se activa solo de forma explícita.
SECURE_HSTS_PRELOAD = env.bool("DJANGO_SECURE_HSTS_PRELOAD", default=False)
# Sin precarga, el aviso W021 de check --deploy es una decisión tomada (no un olvido): se calla
# para que cualquier otro aviso haga fallar `check --deploy --fail-level WARNING`.
if not SECURE_HSTS_PRELOAD:
    SILENCED_SYSTEM_CHECKS = ["security.W021"]
SESSION_COOKIE_SECURE = True
CSRF_COOKIE_SECURE = True
AUTH_REFRESH_COOKIE = {**AUTH_REFRESH_COOKIE, "SECURE": True}

# Detrás de un proxy inverso que termina TLS (Nginx, Cloudflare...).
if env.bool("DJANGO_USE_X_FORWARDED_PROTO", default=False):
    SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")

# Las comprobaciones de salud internas (contenedor, plataforma) llegan por HTTP desde dentro:
# no se redirigen a HTTPS.
SECURE_REDIRECT_EXEMPT = [r"^api/v1/health/"]

API_DOCS_ENABLED = env.bool("API_DOCS_ENABLED", default=False)

# La web de producción solo reenvía /api/, /admin/ y /static/ al backend (el Nginx de la imagen
# web o la regla equivalente de la CDN; ADR 0052): una administración fuera de /admin/ quedaría
# inaccesible. Ruta no predecible: DJANGO_ADMIN_URL=admin/<algo-aleatorio>/.
if not DJANGO_ADMIN_URL.startswith("admin/"):
    raise ImproperlyConfigured(
        "DJANGO_ADMIN_URL debe empezar por admin/ (p. ej., admin/gestion-xxxxxxxx/): la web "
        f"solo reenvía /api/, /admin/ y /static/ al backend (ahora: «{DJANGO_ADMIN_URL}»)."
    )

# --- Estáticos de la administración (ADR 0052) ---------------------------------------------------
STORAGES = PRODUCTION_STORAGES
MIDDLEWARE = list(MIDDLEWARE)
MIDDLEWARE.insert(
    MIDDLEWARE.index("django.middleware.security.SecurityMiddleware") + 1,
    "whitenoise.middleware.WhiteNoiseMiddleware",
)

# --- Observabilidad (ADR 0053) --------------------------------------------------------------------
# Registros JSON (DJANGO_LOG_FORMAT=standard vuelve al texto para depurar).
LOGGING = copy.deepcopy(LOGGING)
LOGGING["handlers"]["console"]["formatter"] = env("DJANGO_LOG_FORMAT", default="json")
# Seguimiento de errores opcional (Sentry o GlitchTip): sin SENTRY_DSN no se envía nada.
SENTRY_DSN = env("SENTRY_DSN", default="")
if SENTRY_DSN:
    init_error_tracking(
        dsn=SENTRY_DSN,
        environment=env("SENTRY_ENVIRONMENT", default="production"),
        release=f"anatomy-lab-3d@{APP_VERSION}",
        traces_sample_rate=env.float("SENTRY_TRACES_SAMPLE_RATE", default=0.0),
    )

# Los datos ficticios nunca se publican en producción.
ANATOMY_ALLOW_FICTITIOUS_CONTENT = False

# --- Planes y pagos (ADR 0049) ------------------------------------------------------------------
# El proveedor simulado no existe en producción. Hoy no hay ningún adaptador de un proveedor
# real (es una decisión pendiente del responsable), así que el cobro no puede activarse.
BILLING_SIMULATED_ALLOWED = False
REAL_BILLING_PROVIDERS: tuple[str, ...] = ()
if BILLING_PROVIDER == "simulated":
    raise ImproperlyConfigured("El proveedor de pago simulado no puede usarse en producción.")
if BILLING_ENABLED and BILLING_PROVIDER not in REAL_BILLING_PROVIDERS:
    raise ImproperlyConfigured(
        "BILLING_ENABLED exige un proveedor de pago real integrado (ADR 0049); "
        f"«{BILLING_PROVIDER or 'ninguno'}» no lo es."
    )
