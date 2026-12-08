"""Aplicación Celery de ANATOMY LAB 3D (tareas asíncronas con Redis como broker)."""

import os

from celery import Celery

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings.development")

app = Celery("anatomy_lab")
# Todas las opciones de Celery se leen de settings con el prefijo CELERY_.
app.config_from_object("django.conf:settings", namespace="CELERY")
app.autodiscover_tasks()
