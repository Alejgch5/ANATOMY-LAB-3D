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

# La imagen de producción (usuario sin privilegios, Gunicorn, estáticos) se
# define en la Fase 10. Ver docs/DEPLOYMENT.md.
