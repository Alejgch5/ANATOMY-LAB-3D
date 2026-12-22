# syntax=docker/dockerfile:1
# Imagen del backend Django de ANATOMY LAB 3D.
# Contexto de construcción: apps/backend (ver docker-compose.yml).

FROM python:3.13-slim AS base
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1
WORKDIR /app

# --- Desarrollo: el código se monta como volumen; solo se instalan dependencias. ---
FROM base AS development
# gettext: compilemessages / makemessages (traducciones de Django).
# La caché de índices de apt se elimina dentro de la imagen para reducir su tamaño.
RUN apt-get update \
    && apt-get install -y --no-install-recommends gettext \
    && apt-get clean \
    && rm -rf /var/lib/apt/lists/*
COPY requirements/ /tmp/requirements/
RUN pip install -r /tmp/requirements/dev.txt
EXPOSE 8000
CMD ["python", "manage.py", "runserver", "0.0.0.0:8000"]

# --- Producción (Fase 10, ADR 0052): imagen inmutable, sin privilegios y con Gunicorn. ---
# La misma imagen sirve la API (CMD por defecto), los workers y beat de Celery (otro comando).
# Las migraciones son un paso de publicación aparte: `python manage.py migrate`.
FROM base AS production
ENV DJANGO_SETTINGS_MODULE=config.settings.production \
    PORT=8000
COPY requirements/ /tmp/requirements/
RUN pip install -r /tmp/requirements/prod.txt && rm -rf /tmp/requirements
RUN groupadd --system --gid 10001 app \
    && useradd --system --uid 10001 --gid app --home-dir /app --no-create-home \
        --shell /usr/sbin/nologin app
# El código queda de root y de solo lectura para el usuario que ejecuta la aplicación.
COPY . /app
# Estáticos de la administración con huella y comprimidos (WhiteNoise), sin base de datos ni
# secretos (config.settings.build), y el código ya compilado (no se escribe al ejecutar).
RUN DJANGO_SETTINGS_MODULE=config.settings.build python manage.py collectstatic --noinput \
    && python -m compileall -q /app
USER app
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=10s --start-period=40s --retries=3 \
    CMD ["python", "manage.py", "healthcheck", "--http"]
CMD ["gunicorn", "config.wsgi:application", "-c", "gunicorn.conf.py"]
