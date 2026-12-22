from celery import shared_task

from .services import expire_subscriptions


@shared_task(name="subscriptions.expire")
def expire() -> int:
    """Red de seguridad: cierra las suscripciones vencidas aunque no llegue el evento."""
    return expire_subscriptions()
