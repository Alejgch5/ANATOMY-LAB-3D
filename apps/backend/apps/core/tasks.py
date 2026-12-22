from celery import shared_task


@shared_task(name="core.ping")
def ping() -> str:
    """Tarea mínima para comprobar que el worker de Celery y el broker responden."""
    return "pong"


@shared_task(name="core.heartbeat", ignore_result=True)
def heartbeat() -> str:
    """Latido de las tareas periódicas: lo programa beat y lo ejecuta un worker (ADR 0053)."""
    from .scheduler import record_heartbeat

    return record_heartbeat().isoformat()
