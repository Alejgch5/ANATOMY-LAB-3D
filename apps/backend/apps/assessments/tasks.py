"""Tareas periódicas del laboratorio de evaluación."""

from celery import shared_task

from . import services


@shared_task(name="assessments.release_results")
def release_results() -> int:
    """Registra el dominio de los exámenes de curso cuyos resultados ya se pueden ver."""
    return services.release_results()
