from celery import shared_task


@shared_task(name="core.ping")
def ping() -> str:
    """Tarea mínima para comprobar que el worker de Celery y el broker responden."""
    return "pong"
