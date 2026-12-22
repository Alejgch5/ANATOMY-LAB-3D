"""Correos de la cuenta: verificación del correo y restablecimiento de la contraseña.

Los enlaces llevan a la web (``WEB_APP_URL``), que muestra la página y llama a la API. El
token se genera al enviar, dentro de la tarea de Celery: no pasa por el broker. El correo se
escribe en el idioma en que se pidió (``Accept-Language``).
"""

from enum import StrEnum
from urllib.parse import urlencode

from django.conf import settings
from django.core.mail import EmailMultiAlternatives
from django.template.loader import render_to_string
from django.utils import translation
from django.utils.translation import ngettext

from .models import User
from .verification import make_password_reset_token, make_verification_token


class AccountEmail(StrEnum):
    VERIFY_EMAIL = "verify_email"
    PASSWORD_RESET = "password_reset"  # noqa: S105 (tipo de correo, no una contraseña)


# Página de la web que recibe cada enlace.
PAGES = {
    AccountEmail.VERIFY_EMAIL: "/verify-email",
    AccountEmail.PASSWORD_RESET: "/reset-password",
}


def link_for(kind: AccountEmail, token: str) -> str:
    return f"{settings.WEB_APP_URL}{PAGES[kind]}?{urlencode({'token': token})}"


def _duration(seconds: int) -> str:
    """Validez legible del enlace («1 hora», «3 días»...), en el idioma activo."""
    if seconds % 86400 == 0:
        days = seconds // 86400
        return ngettext("%(count)d day", "%(count)d days", days) % {"count": days}
    hours = max(1, round(seconds / 3600))
    return ngettext("%(count)d hour", "%(count)d hours", hours) % {"count": hours}


def send_account_email(kind: AccountEmail, user: User, language: str) -> None:
    if kind == AccountEmail.VERIFY_EMAIL:
        token = make_verification_token(user)
        valid_for = settings.ACCOUNT_EMAIL_VERIFICATION_MAX_AGE
    else:
        token = make_password_reset_token(user)
        valid_for = settings.PASSWORD_RESET_TIMEOUT
    if language not in dict(settings.LANGUAGES):
        language = settings.LANGUAGE_CODE
    with translation.override(language):
        context = {
            "app_name": settings.APP_NAME,
            "first_name": user.first_name,
            "link": link_for(kind, token),
            "valid_for": _duration(valid_for),
        }
        subject = render_to_string(f"accounts/email/{kind}_subject.txt", context)
        text = render_to_string(f"accounts/email/{kind}.txt", context)
        html = render_to_string(f"accounts/email/{kind}.html", context)
    message = EmailMultiAlternatives(
        subject=" ".join(subject.split()),
        body=text,
        from_email=settings.DEFAULT_FROM_EMAIL,
        to=[user.email],
    )
    message.attach_alternative(html, "text/html")
    message.send()
