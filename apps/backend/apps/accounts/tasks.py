from celery import shared_task
from django.utils import timezone
from rest_framework_simplejwt.token_blacklist.models import OutstandingToken

from .emails import AccountEmail
from .emails import send_account_email as deliver
from .models import User


@shared_task(name="accounts.flush_expired_tokens")
def flush_expired_tokens() -> int:
    """Borra los refresh tokens caducados y su entrada en la lista negra.

    Equivale a ``manage.py flushexpiredtokens``; la programa Celery beat a diario.
    """
    deleted, _ = OutstandingToken.objects.filter(expires_at__lte=timezone.now()).delete()
    return deleted


@shared_task(
    name="accounts.send_account_email",
    autoretry_for=(OSError,),  # incluye los errores de SMTP y de red
    retry_backoff=True,
    max_retries=5,
)
def send_account_email(kind: str, user_id: str, language: str) -> bool:
    """Genera el token y envía el correo. Omite cuentas inactivas o ya verificadas."""
    email = AccountEmail(kind)
    user = User.objects.filter(pk=user_id, is_active=True).first()
    if user is None or (email == AccountEmail.VERIFY_EMAIL and user.email_verified):
        return False
    deliver(email, user, language)
    return True
