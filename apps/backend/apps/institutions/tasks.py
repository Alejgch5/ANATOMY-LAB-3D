"""Tareas de la plataforma universitaria."""

from celery import shared_task

from .emails import send_invitation
from .models import Invitation


@shared_task(
    name="institutions.send_invitation_email",
    autoretry_for=(OSError,),  # incluye los errores de SMTP y de red
    retry_backoff=True,
    max_retries=5,
)
def send_invitation_email(invitation_id: str, language: str) -> bool:
    """Avisa por correo de una invitación que sigue pendiente."""
    invitation = (
        Invitation.objects.select_related("institution", "invited_by")
        .filter(pk=invitation_id)
        .first()
    )
    if invitation is None or invitation.status() != "PENDING":
        return False
    send_invitation(invitation, language)
    return True
