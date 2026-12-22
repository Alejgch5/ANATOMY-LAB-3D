"""Configuración base de Django para ANATOMY LAB 3D.

Los valores que dependen del entorno se leen de variables de entorno (ver
``.env.example`` en la raíz del repositorio). Los módulos ``development``,
``test`` y ``production`` extienden esta configuración y validan lo propio de
cada entorno. No se almacenan credenciales en el código.
"""

import os
from datetime import timedelta
from pathlib import Path

import environ
from celery.schedules import crontab
from django.utils.translation import gettext_lazy as _

# apps/backend/
BASE_DIR = Path(__file__).resolve().parent.parent.parent

env = environ.Env()

# En ejecución nativa se lee el .env de la raíz del monorepositorio. Las variables
# ya presentes en el entorno (p. ej., definidas por Docker Compose) tienen prioridad.
_ENV_FILE = Path(os.environ.get("DJANGO_ENV_FILE", BASE_DIR.parent.parent / ".env"))
if _ENV_FILE.is_file():
    environ.Env.read_env(str(_ENV_FILE), overwrite=False)

# --- Identidad del servicio ----------------------------------------------------
APP_NAME = "ANATOMY LAB 3D"
APP_VERSION = "0.5.0"
# Versión del contrato OpenAPI de /api/v1/ (independiente de la versión de la app).
API_CONTRACT_VERSION = "1.10.0"

# --- Núcleo --------------------------------------------------------------------
DEBUG = env.bool("DJANGO_DEBUG", default=False)
SECRET_KEY = env("DJANGO_SECRET_KEY", default="")
ALLOWED_HOSTS: list[str] = env.list("DJANGO_ALLOWED_HOSTS", default=[])
# Ruta de la administración. Vacía cuenta como ausente: montarla en la raíz haría que su vista
# final redirigiera al inicio de sesión cualquier ruta, también la API.
DJANGO_ADMIN_URL = (env("DJANGO_ADMIN_URL", default="").strip().strip("/") or "admin") + "/"
API_DOCS_ENABLED = env.bool("API_DOCS_ENABLED", default=False)

INSTALLED_APPS = [
    # Administración con acceso por roles (config/admin.py).
    "config.apps.AnatomyLabAdminConfig",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    "django.contrib.postgres",
    # Terceros
    "rest_framework",
    "rest_framework_simplejwt.token_blacklist",
    "django_filters",
    "corsheaders",
    "drf_spectacular",
    # Módulos de ANATOMY LAB 3D (monolito modular)
    "apps.core",
    "apps.accounts",
    "apps.references",
    "apps.anatomy",
    "apps.assets",
    "apps.learning",
    "apps.progress",
    "apps.assessments",
    "apps.offline",
    "apps.review",
    "apps.institutions",
    "apps.subscriptions",
]

MIDDLEWARE = [
    # Identificador de cada petición en los registros y en la respuesta (ADR 0053). El primero:
    # también lo llevan las respuestas que corta otro middleware (p. ej., la redirección a HTTPS).
    "apps.core.request_id.RequestIdMiddleware",
    "django.middleware.security.SecurityMiddleware",
    "corsheaders.middleware.CorsMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.locale.LocaleMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

ROOT_URLCONF = "config.urls"
WSGI_APPLICATION = "config.wsgi.application"
ASGI_APPLICATION = "config.asgi.application"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]

# --- Base de datos (PostgreSQL) -------------------------------------------------
DATABASES = {
    "default": {
        "ENGINE": "django.db.backends.postgresql",
        "NAME": env("POSTGRES_DB", default="anatomy_lab"),
        "USER": env("POSTGRES_USER", default="anatomy_lab"),
        "PASSWORD": env("POSTGRES_PASSWORD", default=""),
        "HOST": env("POSTGRES_HOST", default="localhost"),
        "PORT": env.int("POSTGRES_PORT", default=5432),
        "CONN_MAX_AGE": env.int("DJANGO_DB_CONN_MAX_AGE", default=60),
        "CONN_HEALTH_CHECKS": True,
        "OPTIONS": {"connect_timeout": 5},
    }
}
DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

# --- Caché y limitación de peticiones (Redis) -----------------------------------
CACHES = {
    "default": {
        "BACKEND": "django.core.cache.backends.redis.RedisCache",
        "LOCATION": env("REDIS_URL", default="redis://localhost:6379/0"),
        "KEY_PREFIX": "alab",
        "TIMEOUT": 300,
        "OPTIONS": {"socket_connect_timeout": 2, "socket_timeout": 2},
    }
}

# --- Usuarios y contraseñas -----------------------------------------------------
AUTH_USER_MODEL = "accounts.User"

# Argon2id como algoritmo principal (recomendación OWASP); PBKDF2 como respaldo.
PASSWORD_HASHERS = [
    "django.contrib.auth.hashers.Argon2PasswordHasher",
    "django.contrib.auth.hashers.PBKDF2PasswordHasher",
    "django.contrib.auth.hashers.PBKDF2SHA1PasswordHasher",
    "django.contrib.auth.hashers.ScryptPasswordHasher",
]

AUTH_PASSWORD_VALIDATORS = [
    {
        "NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator",
        "OPTIONS": {"user_attributes": ("email", "first_name", "last_name")},
    },
    {
        "NAME": "django.contrib.auth.password_validation.MinimumLengthValidator",
        "OPTIONS": {"min_length": 10},
    },
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]

# --- Internacionalización ---------------------------------------------------------
# Español es el idioma principal; inglés, el adicional. El latín anatómico es
# contenido (terminología), no un idioma de interfaz.
LANGUAGE_CODE = "es"
LANGUAGES = [("es", _("Spanish")), ("en", _("English"))]
LOCALE_PATHS = [BASE_DIR / "locale"]
TIME_ZONE = "UTC"
USE_I18N = True
USE_TZ = True

# --- Archivos estáticos ---------------------------------------------------------
STATIC_URL = "static/"
STATIC_ROOT = env.path("DJANGO_STATIC_ROOT", default=BASE_DIR / "staticfiles")
# En producción, WhiteNoise sirve los estáticos de la administración con huella y caché larga
# (ADR 0052). Lo usan production.py y build.py (para recogerlos al construir la imagen).
PRODUCTION_STORAGES = {
    "default": {"BACKEND": "django.core.files.storage.FileSystemStorage"},
    "staticfiles": {"BACKEND": "whitenoise.storage.CompressedManifestStaticFilesStorage"},
}

# --- Django REST Framework --------------------------------------------------------
THROTTLE_RATES = {
    "anon": env("THROTTLE_RATE_ANON", default="120/minute"),
    "user": env("THROTTLE_RATE_USER", default="600/minute"),
    "auth": env("THROTTLE_RATE_AUTH", default="10/minute"),
    # Reportes de errores de contenido enviados por los usuarios.
    "reports": env("THROTTLE_RATE_REPORTS", default="20/hour"),
    # Invitaciones a una institución (cada una envía un correo; ADR 0045).
    "invitations": env("THROTTLE_RATE_INVITATIONS", default="60/hour"),
    # Entrar en un curso con su código (evita probar códigos a ciegas; ADR 0046).
    "join": env("THROTTLE_RATE_JOIN", default="20/hour"),
    # Empezar un pago (cada uno crea una sesión en el proveedor; ADR 0049).
    "billing": env("THROTTLE_RATE_BILLING", default="20/hour"),
}

REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": [
        "rest_framework_simplejwt.authentication.JWTAuthentication",
    ],
    # Seguro por defecto: cada vista pública debe declararlo explícitamente.
    "DEFAULT_PERMISSION_CLASSES": ["rest_framework.permissions.IsAuthenticated"],
    "DEFAULT_RENDERER_CLASSES": ["rest_framework.renderers.JSONRenderer"],
    "DEFAULT_PARSER_CLASSES": ["rest_framework.parsers.JSONParser"],
    "DEFAULT_PAGINATION_CLASS": "apps.core.pagination.StandardPagination",
    "PAGE_SIZE": 20,
    "DEFAULT_FILTER_BACKENDS": [
        "django_filters.rest_framework.DjangoFilterBackend",
        "rest_framework.filters.SearchFilter",
        "rest_framework.filters.OrderingFilter",
    ],
    "DEFAULT_THROTTLE_CLASSES": [
        "rest_framework.throttling.AnonRateThrottle",
        "rest_framework.throttling.UserRateThrottle",
    ],
    "DEFAULT_THROTTLE_RATES": THROTTLE_RATES,
    # Número de proxies inversos de confianza delante de Django (Nginx, Cloudflare...).
    # Necesario para identificar la IP real del cliente al limitar peticiones.
    "NUM_PROXIES": env.int("DJANGO_NUM_PROXIES", default=None),
    "DEFAULT_SCHEMA_CLASS": "drf_spectacular.openapi.AutoSchema",
    "EXCEPTION_HANDLER": "apps.core.exceptions.api_exception_handler",
    "TEST_REQUEST_DEFAULT_FORMAT": "json",
}

# --- JWT (access token en memoria del cliente; refresh token en cookie httpOnly) ---
SIMPLE_JWT = {
    "ACCESS_TOKEN_LIFETIME": timedelta(
        minutes=env.int("JWT_ACCESS_TOKEN_LIFETIME_MINUTES", default=10)
    ),
    "REFRESH_TOKEN_LIFETIME": timedelta(days=env.int("JWT_REFRESH_TOKEN_LIFETIME_DAYS", default=7)),
    "ROTATE_REFRESH_TOKENS": True,
    "BLACKLIST_AFTER_ROTATION": True,
    "UPDATE_LAST_LOGIN": False,
    "ALGORITHM": "HS256",
    "AUTH_HEADER_TYPES": ("Bearer",),
    "USER_ID_FIELD": "id",
    "USER_ID_CLAIM": "user_id",
}
# Clave de firma independiente opcional. Si no se define, simplejwt usa SECRET_KEY.
if env("JWT_SIGNING_KEY", default=""):
    SIMPLE_JWT["SIGNING_KEY"] = env("JWT_SIGNING_KEY")

# Un refresh token ya rotado que vuelve a usarse indica un posible robo: se cierran
# todas las sesiones del usuario. Dentro de este margen (segundos) se asume una
# petición simultánea legítima y solo se rechaza (ver ADR 0017).
AUTH_REFRESH_REUSE_LEEWAY_SECONDS = env.int("AUTH_REFRESH_REUSE_LEEWAY_SECONDS", default=30)

AUTH_REFRESH_COOKIE = {
    "NAME": env("AUTH_REFRESH_COOKIE_NAME", default="alab_refresh"),
    # La cookie solo viaja a los endpoints de autenticación.
    "PATH": "/api/v1/auth/",
    "DOMAIN": env("AUTH_REFRESH_COOKIE_DOMAIN", default=None),
    "SECURE": env.bool("AUTH_REFRESH_COOKIE_SECURE", default=True),
    "SAMESITE": env("AUTH_REFRESH_COOKIE_SAMESITE", default="Strict"),
}

# --- CORS / CSRF ----------------------------------------------------------------
# En desarrollo el frontend usa el proxy de Vite (mismo origen) y no necesita CORS.
CORS_ALLOWED_ORIGINS: list[str] = env.list("CORS_ALLOWED_ORIGINS", default=[])
CORS_ALLOW_CREDENTIALS = True
CORS_URLS_REGEX = r"^/api/.*$"
CSRF_TRUSTED_ORIGINS: list[str] = env.list("CSRF_TRUSTED_ORIGINS", default=[])

# --- Cabeceras de seguridad comunes ------------------------------------------------
SECURE_CONTENT_TYPE_NOSNIFF = True
SECURE_REFERRER_POLICY = "strict-origin-when-cross-origin"
SECURE_CROSS_ORIGIN_OPENER_POLICY = "same-origin"
X_FRAME_OPTIONS = "DENY"
SESSION_COOKIE_HTTPONLY = True

# --- OpenAPI (drf-spectacular) --------------------------------------------------------
SPECTACULAR_SETTINGS = {
    "TITLE": "ANATOMY LAB 3D API",
    "DESCRIPTION": (
        "API REST de ANATOMY LAB 3D. Todas las rutas usan el prefijo /api/v1/. "
        "Los errores siguen un formato uniforme: {code, detail, errors?}."
    ),
    "VERSION": API_CONTRACT_VERSION,
    "SERVE_INCLUDE_SCHEMA": False,
    "COMPONENT_SPLIT_REQUEST": True,
    "SCHEMA_PATH_PREFIX": r"/api/v1",
    "TAGS": [
        {"name": "system", "description": "Estado y metadatos del servicio."},
        {"name": "auth", "description": "Registro, inicio de sesión y gestión de tokens."},
        {"name": "users", "description": "Cuenta del usuario autenticado."},
        {
            "name": "anatomy",
            "description": (
                "Contenido anatómico publicado (lectura pública), activos 3D y reportes de errores."
            ),
        },
    ],
    "ENUM_NAME_OVERRIDES": {
        "RoleCodeEnum": "apps.accounts.roles.RoleCode",
        "HealthStatusEnum": "apps.core.health.HEALTH_STATUS_CHOICES",
        "StructureTypeEnum": "apps.anatomy.choices.StructureType",
        "AnatomicalLayerEnum": "apps.anatomy.choices.AnatomicalLayer",
        "NameLanguageEnum": "apps.anatomy.choices.NameLanguage",
        "NameTypeEnum": "apps.anatomy.choices.NameType",
        "ExternalIdSystemEnum": "apps.anatomy.choices.ExternalIdSystem",
        "HierarchyTypeEnum": "apps.anatomy.choices.HierarchyType",
        "RelationshipCategoryEnum": "apps.anatomy.choices.RelationshipCategory",
        "RelationshipModalityEnum": "apps.anatomy.choices.RelationshipModality",
        "RelationDirectionEnum": "apps.anatomy.choices.RelationDirection",
        "LandmarkTypeEnum": "apps.anatomy.choices.LandmarkType",
        "DetailKindEnum": "apps.anatomy.choices.DetailKind",
        "ReportCategoryEnum": "apps.anatomy.choices.ReportCategory",
        "ReportStatusEnum": "apps.anatomy.choices.ReportStatus",
        "EntityTypeEnum": "apps.anatomy.choices.EntityType",
        "AssetTypeEnum": "apps.assets.choices.AssetType",
        "LevelOfDetailEnum": "apps.assets.choices.LevelOfDetail",
        "FileFormatEnum": "apps.assets.choices.FileFormat",
        "LateralityEnum": "apps.assets.choices.Laterality",
        "LearningKindEnum": "apps.learning.choices.LearningKind",
        "SyncEventStatusEnum": "apps.progress.models.SyncEventStatus",
        "LearningLevelEnum": "apps.learning.choices.LearningLevel",
        "CameraViewEnum": "apps.learning.choices.CameraView",
        "SourceTypeEnum": "apps.references.models.SourceType",
        "AcademicReviewStateStatusEnum": "apps.core.editorial.AcademicStatus",
        "QuestionKindEnum": "apps.assessments.choices.QuestionKind",
        "AssessmentModeEnum": "apps.assessments.choices.AssessmentMode",
        "AttemptStatusEnum": "apps.assessments.choices.AttemptStatus",
        "IsolationModeEnum": "apps.learning.scenes.ISOLATION_MODES",
        "InstitutionRoleEnum": "apps.institutions.choices.InstitutionRole",
        "CourseStatusEnum": "apps.institutions.choices.CourseStatus",
        "CourseRoleEnum": "apps.institutions.choices.CourseRole",
        "CourseItemKindEnum": "apps.institutions.choices.CourseItemKind",
        "ResultsVisibilityEnum": "apps.institutions.choices.ResultsVisibility",
        "InvitationStatusEnum": "apps.institutions.choices.InvitationStatus",
        "PlanEnum": "apps.subscriptions.choices.Plan",
        "PlanSourceEnum": "apps.subscriptions.choices.PlanSource",
        "SubscriptionStatusEnum": "apps.subscriptions.choices.SubscriptionStatus",
        "CheckoutStatusEnum": "apps.subscriptions.choices.CheckoutStatus",
        "FeatureEnum": "apps.subscriptions.plans.Feature",
        "LearningAccessEnum": "apps.learning.choices.LearningAccess",
    },
}

# --- Celery ---------------------------------------------------------------------------------
CELERY_BROKER_URL = env("CELERY_BROKER_URL", default="redis://localhost:6379/1")
CELERY_RESULT_BACKEND = env("CELERY_RESULT_BACKEND", default=None)
CELERY_TASK_IGNORE_RESULT = CELERY_RESULT_BACKEND is None
CELERY_TIMEZONE = TIME_ZONE
CELERY_TASK_TIME_LIMIT = 300
CELERY_TASK_SOFT_TIME_LIMIT = 240
CELERY_BROKER_CONNECTION_RETRY_ON_STARTUP = True
CELERY_TASK_ALWAYS_EAGER = False
# Tareas periódicas (servicio "beat" de Docker Compose).
CELERY_BEAT_SCHEDULE = {
    # Latido de las tareas periódicas, que vigila /api/v1/health/scheduler/ (ADR 0053).
    "core.heartbeat": {"task": "core.heartbeat", "schedule": 60.0},
    "accounts.flush-expired-tokens": {
        "task": "accounts.flush_expired_tokens",
        "schedule": crontab(hour=3, minute=17),
    },
    # Exámenes de curso con los resultados al cerrar la ventana (ADR 0046).
    "assessments.release-results": {
        "task": "assessments.release_results",
        "schedule": crontab(minute="*/10"),
    },
    # Red de seguridad de las suscripciones: cierra las vencidas (ADR 0049).
    "subscriptions.expire": {
        "task": "subscriptions.expire",
        "schedule": crontab(minute=23),
    },
}

# Sin un latido más reciente que esto (segundos), /api/v1/health/scheduler/ responde 503.
SCHEDULER_MAX_AGE_SECONDS = env.int("SCHEDULER_MAX_AGE_SECONDS", default=5 * 60)

# --- Correo y enlaces a la web --------------------------------------------------------------
# Proveedor de producción: Resend (decisión del 13-12-2026), con el adaptador
# apps.core.mail.ResendEmailBackend que production.py usa por defecto. El proveedor se elige
# solo aquí: en desarrollo los correos se guardan como archivos (development.py) y en las
# pruebas, en memoria. La clave de Resend llega por entorno y nunca va al repositorio.
EMAIL_BACKEND = env("EMAIL_BACKEND", default="django.core.mail.backends.smtp.EmailBackend")
RESEND_API_KEY = env("RESEND_API_KEY", default="")
EMAIL_HOST = env("EMAIL_HOST", default="localhost")
EMAIL_PORT = env.int("EMAIL_PORT", default=587)
EMAIL_HOST_USER = env("EMAIL_HOST_USER", default="")
EMAIL_HOST_PASSWORD = env("EMAIL_HOST_PASSWORD", default="")
EMAIL_USE_TLS = env.bool("EMAIL_USE_TLS", default=True)
EMAIL_TIMEOUT = env.int("EMAIL_TIMEOUT", default=10)
EMAIL_FILE_PATH = env("EMAIL_FILE_PATH", default=str(BASE_DIR / "tmp" / "emails"))
DEFAULT_FROM_EMAIL = env("DEFAULT_FROM_EMAIL", default="ANATOMY LAB 3D <no-reply@localhost>")
# Origen de la web: los enlaces de los correos llevan a sus páginas.
WEB_APP_URL = env("WEB_APP_URL", default="http://localhost:5173").rstrip("/")
# Validez de los enlaces (segundos). PASSWORD_RESET_TIMEOUT es el ajuste de Django.
PASSWORD_RESET_TIMEOUT = env.int("PASSWORD_RESET_TIMEOUT", default=60 * 60)
ACCOUNT_EMAIL_VERIFICATION_MAX_AGE = env.int(
    "ACCOUNT_EMAIL_VERIFICATION_MAX_AGE", default=3 * 24 * 60 * 60
)
# Como máximo un correo de cada tipo por cuenta en este intervalo (segundos): evita que se
# use el formulario para inundar un buzón.
ACCOUNT_EMAIL_COOLDOWN = env.int("ACCOUNT_EMAIL_COOLDOWN", default=60)
# Con el registro abierto a usuarios reales, guardar el progreso y reportar errores exigen
# haber confirmado el correo (decisión del 13-12-2026). Desactivado en desarrollo y pruebas
# internas; production.py lo activa salvo que se indique lo contrario.
ACCOUNTS_REQUIRE_VERIFIED_EMAIL = env.bool("ACCOUNTS_REQUIRE_VERIFIED_EMAIL", default=False)

# --- Contenido anatómico -------------------------------------------------------------
# Los datos ficticios (desarrollo y pruebas) solo pueden publicarse si se permite
# aquí; production.py lo prohíbe siempre.
ANATOMY_ALLOW_FICTITIOUS_CONTENT = env.bool("ANATOMY_ALLOW_FICTITIOUS_CONTENT", default=False)
# Origen (CDN o almacenamiento S3 compatible) de los archivos de los activos 3D.
ANATOMY_ASSETS_BASE_URL = env("ANATOMY_ASSETS_BASE_URL", default="")

# --- Planes y pagos (Fase 9, ADR 0049) ------------------------------------------------------
# El cobro está desactivado por defecto: activarlo exige un proveedor configurado. Los precios
# no viven aquí (sección 13: sin precios hasta analizar los costes); los fijará el proveedor.
BILLING_ENABLED = env.bool("BILLING_ENABLED", default=False)
BILLING_PROVIDER = env("BILLING_PROVIDER", default="")
# El proveedor simulado solo existe en desarrollo y pruebas; production.py lo prohíbe.
BILLING_SIMULATED_ALLOWED = env.bool("BILLING_SIMULATED_ALLOWED", default=False)
BILLING_SIMULATED_WEBHOOK_SECRET = env(
    "BILLING_SIMULATED_WEBHOOK_SECRET", default="solo-para-desarrollo-no-es-secreto"
)
BILLING_SIMULATED_PERIOD_DAYS = env.int("BILLING_SIMULATED_PERIOD_DAYS", default=30)
# Minutos que sigue abierto un pago y días de gracia tras un cobro fallido.
BILLING_CHECKOUT_TTL_MINUTES = env.int("BILLING_CHECKOUT_TTL_MINUTES", default=60)
BILLING_GRACE_DAYS = env.int("BILLING_GRACE_DAYS", default=7)

# --- Registro de eventos (logging) --------------------------------------------------------
LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "filters": {"request_id": {"()": "apps.core.request_id.RequestIdFilter"}},
    "formatters": {
        "standard": {"format": "%(asctime)s %(levelname)s [%(name)s] [%(request_id)s] %(message)s"},
        # Producción: un objeto JSON por línea (ADR 0053).
        "json": {"()": "apps.core.observability.JsonFormatter"},
    },
    "handlers": {
        "console": {
            "class": "logging.StreamHandler",
            "formatter": "standard",
            "filters": ["request_id"],
        },
    },
    "root": {"handlers": ["console"], "level": env("DJANGO_LOG_LEVEL", default="INFO")},
    "loggers": {
        "django.db.backends": {"level": "WARNING"},
    },
}
