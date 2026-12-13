"""Configuración de producción.

Exige que los secretos y hosts lleguen por variables de entorno y activa las
protecciones HTTPS. Validar con: ``python manage.py check --deploy``.
"""

from django.core.exceptions import ImproperlyConfigured

from .base import *
from .base import ALLOWED_HOSTS, AUTH_REFRESH_COOKIE, REST_FRAMEWORK, SECRET_KEY, env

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

# --- HTTPS y cookies ----------------------------------------------------------------
SECURE_SSL_REDIRECT = env.bool("DJANGO_SECURE_SSL_REDIRECT", default=True)
SECURE_HSTS_SECONDS = env.int("DJANGO_SECURE_HSTS_SECONDS", default=60 * 60 * 24 * 365)
SECURE_HSTS_INCLUDE_SUBDOMAINS = env.bool("DJANGO_SECURE_HSTS_INCLUDE_SUBDOMAINS", default=True)
# La precarga HSTS es difícil de revertir: se activa solo de forma explícita.
SECURE_HSTS_PRELOAD = env.bool("DJANGO_SECURE_HSTS_PRELOAD", default=False)
SESSION_COOKIE_SECURE = True
CSRF_COOKIE_SECURE = True
AUTH_REFRESH_COOKIE = {**AUTH_REFRESH_COOKIE, "SECURE": True}

# Detrás de un proxy inverso que termina TLS (Nginx, Cloudflare...).
if env.bool("DJANGO_USE_X_FORWARDED_PROTO", default=False):
    SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")

API_DOCS_ENABLED = env.bool("API_DOCS_ENABLED", default=False)

# Los datos ficticios nunca se publican en producción.
ANATOMY_ALLOW_FICTITIOUS_CONTENT = False
