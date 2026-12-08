from celery import shared_task
from django.utils import timezone
from rest_framework_simplejwt.token_blacklist.models import OutstandingToken


@shared_task(name="accounts.flush_expired_tokens")
def flush_expired_tokens() -> int:
    """Borra los refresh tokens caducados y su entrada en la lista negra.

    Equivale a ``manage.py flushexpiredtokens``; la programa Celery beat a diario.
    """
    deleted, _ = OutstandingToken.objects.filter(expires_at__lte=timezone.now()).delete()
    return deleted
