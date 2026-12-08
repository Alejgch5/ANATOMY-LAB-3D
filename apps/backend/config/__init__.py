"""Proyecto Django de ANATOMY LAB 3D.

Se importa la aplicación de Celery para que las tareas con ``@shared_task``
queden registradas al arrancar Django.
"""

from .celery import app as celery_app

__all__ = ("celery_app",)
