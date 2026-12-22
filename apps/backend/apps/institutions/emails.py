"""Correo de invitación a una institución (ADR 0045).

El enlace lleva a la página de invitaciones de la web: la invitación se acepta allí, con la
sesión del correo invitado ya verificado (no hay token en el enlace).
"""

from django.conf import settings
from django.core.mail import EmailMultiAlternatives
from django.template.loader import render_to_string
from django.utils import translation

from .membership import INVITATION_DAYS
from .models import Invitation

INVITATIONS_PAGE = "/app/invitations"


def send_invitation(invitation: Invitation, language: str) -> None:
    if language not in dict(settings.LANGUAGES):
        language = settings.LANGUAGE_CODE
    inviter = invitation.invited_by
    with translation.override(language):
        context = {
            "app_name": settings.APP_NAME,
            "institution": invitation.institution.name,
            "role": invitation.get_role_display(),
            "inviter": inviter.get_full_name() if inviter else "",
            "link": f"{settings.WEB_APP_URL}{INVITATIONS_PAGE}",
            "days": INVITATION_DAYS,
        }
        subject = render_to_string("institutions/email/invitation_subject.txt", context)
        text = render_to_string("institutions/email/invitation.txt", context)
        html = render_to_string("institutions/email/invitation.html", context)
    message = EmailMultiAlternatives(
        subject=" ".join(subject.split()),
        body=text,
        from_email=settings.DEFAULT_FROM_EMAIL,
        to=[invitation.email],
    )
    message.attach_alternative(html, "text/html")
    message.send()
