"""Instituciones, membresías e invitaciones (ADR 0045).

Las invitaciones se aceptan con la sesión del correo invitado, ya verificado: es la prueba de
identidad que impide quedarse con el rol de otra persona registrando su correo.
"""

from datetime import timedelta
from typing import Any

from django.conf import settings
from django.db import transaction
from django.db.models import Q
from django.utils import timezone
from django.utils.translation import gettext_lazy as _

from apps.accounts.models import User
from apps.core import audit
from apps.core.models import AuditAction

from .choices import CourseRole, InstitutionRole
from .errors import ConflictError, ForbiddenError, InvalidDataError
from .licensing import check_seat, require_license
from .models import Enrollment, Institution, Invitation, Membership

INVITATION_DAYS = 14


def ensure_active(institution: Institution) -> None:
    if not institution.is_active:
        raise ConflictError("institution_inactive", _("The institution is inactive."))


def grant_role(
    institution: Institution, user: User, role: str, actor: Any = None
) -> tuple[Membership, bool]:
    membership, created = Membership.objects.get_or_create(
        institution=institution,
        user=user,
        role=role,
        defaults={"created_by": actor if getattr(actor, "is_authenticated", False) else None},
    )
    if created:
        audit.record(
            actor,
            AuditAction.ROLE_GRANTED,
            membership,
            changes={"institution": str(institution.pk), "role": role, "user": user.email},
        )
    return membership, created


def _admin_count(institution: Institution) -> int:
    return Membership.objects.filter(
        institution=institution, role=InstitutionRole.INSTITUTION_ADMIN
    ).count()


def _drop_enrollments(institution: Institution, user: User, roles: set[str]) -> None:
    """Al perder un rol institucional, la persona sale de los cursos con ese papel."""
    course_roles = []
    if InstitutionRole.TEACHER in roles:
        course_roles.append(CourseRole.TEACHER)
    if InstitutionRole.STUDENT in roles:
        course_roles.append(CourseRole.STUDENT)
    if course_roles:
        Enrollment.objects.filter(
            course__institution=institution, user=user, role__in=course_roles
        ).delete()


# --- Invitaciones -----------------------------------------------------------------------------


@transaction.atomic
def invite(
    actor: Any, institution: Institution, email: str, role: str, language: str | None = None
) -> Invitation:
    ensure_active(institution)
    require_license(institution)
    email = email.strip().lower()
    if role not in InstitutionRole.values:
        raise InvalidDataError("invalid_role", _("Choose a valid role."), field="role")
    existing_user = User.objects.filter(email__iexact=email).first()
    if (
        existing_user
        and Membership.objects.filter(
            institution=institution, user=existing_user, role=role
        ).exists()
    ):
        raise ConflictError(
            "already_member", _("This person already has that role in the institution.")
        )
    now = timezone.now()
    open_invitations = Invitation.objects.select_for_update().filter(
        institution=institution,
        email=email,
        role=role,
        accepted_at__isnull=True,
        declined_at__isnull=True,
        revoked_at__isnull=True,
    )
    for invitation in open_invitations:
        if invitation.expires_at > now:
            raise ConflictError(
                "already_invited", _("There is already a pending invitation for that address.")
            )
        # Una invitación caducada deja paso a la nueva.
        invitation.revoked_at = now
        invitation.save(update_fields=["revoked_at"])
    invitation = Invitation.objects.create(
        institution=institution,
        email=email,
        role=role,
        invited_by=actor if getattr(actor, "is_authenticated", False) else None,
        expires_at=now + timedelta(days=INVITATION_DAYS),
    )
    audit.record(actor, AuditAction.CREATE, invitation, changes={"email": email, "role": role})
    _queue_invitation_email(invitation, language)
    return invitation


def _queue_invitation_email(invitation: Invitation, language: str | None) -> None:
    from .tasks import send_invitation_email  # Evita la importación circular con las tareas.

    language = language or settings.LANGUAGE_CODE
    invitation_id = str(invitation.pk)
    transaction.on_commit(lambda: send_invitation_email.delay(invitation_id, language))


@transaction.atomic
def revoke_invitation(actor: Any, invitation: Invitation) -> Invitation:
    invitation = Invitation.objects.select_for_update().get(pk=invitation.pk)
    if invitation.status() != "PENDING":
        raise ConflictError("invitation_closed", _("This invitation is no longer pending."))
    invitation.revoked_at = timezone.now()
    invitation.save(update_fields=["revoked_at"])
    audit.record(actor, AuditAction.DELETE, invitation, changes={"revoked": True})
    return invitation


def require_verified_email(user: User) -> None:
    if not user.email_verified:
        raise ForbiddenError(
            "email_not_verified",
            _("Confirm your email address to see and accept invitations."),
        )


def pending_invitations(user: User):
    """Invitaciones abiertas al correo (verificado) del usuario."""
    require_verified_email(user)
    return Invitation.objects.select_related("institution", "invited_by").filter(
        email=user.email.lower(),
        accepted_at__isnull=True,
        declined_at__isnull=True,
        revoked_at__isnull=True,
        expires_at__gt=timezone.now(),
        institution__is_active=True,
    )


def _invitation_for(user: User, invitation_id: Any) -> Invitation:
    require_verified_email(user)
    invitation = (
        Invitation.objects.select_for_update()
        .select_related("institution")
        .filter(pk=invitation_id, email=user.email.lower())
        .first()
    )
    if invitation is None:
        raise ConflictError("invitation_not_found", _("This invitation does not exist."))
    if invitation.status() != "PENDING":
        raise ConflictError("invitation_closed", _("This invitation is no longer pending."))
    ensure_active(invitation.institution)
    return invitation


@transaction.atomic
def accept_invitation(user: User, invitation_id: Any) -> Membership:
    invitation = _invitation_for(user, invitation_id)
    check_seat(invitation.institution, user, invitation.role)
    membership, _created = grant_role(invitation.institution, user, invitation.role, actor=user)
    invitation.accepted_at = timezone.now()
    invitation.accepted_by = user
    invitation.save(update_fields=["accepted_at", "accepted_by"])
    return membership


@transaction.atomic
def decline_invitation(user: User, invitation_id: Any) -> Invitation:
    invitation = _invitation_for(user, invitation_id)
    invitation.declined_at = timezone.now()
    invitation.save(update_fields=["declined_at"])
    audit.record(user, AuditAction.UPDATE, invitation, changes={"declined": True})
    return invitation


# --- Miembros --------------------------------------------------------------------------------


def members(institution: Institution):
    """Usuarios de la institución, con sus roles (lista de la administración)."""
    return (
        User.objects.filter(memberships__institution=institution)
        .distinct()
        .order_by("last_name", "first_name", "email")
    )


def roles_by_user(institution: Institution, users: list[User]) -> dict[Any, list[str]]:
    rows = Membership.objects.filter(institution=institution, user__in=users).values_list(
        "user_id", "role"
    )
    result: dict[Any, list[str]] = {}
    for user_id, role in rows:
        result.setdefault(user_id, []).append(role)
    order = list(InstitutionRole.values)
    return {key: sorted(value, key=order.index) for key, value in result.items()}


@transaction.atomic
def set_roles(actor: Any, institution: Institution, user: User, roles: set[str]) -> set[str]:
    ensure_active(institution)
    if not roles:
        raise InvalidDataError("roles_required", _("Choose at least one role."), field="roles")
    if roles - set(InstitutionRole.values):
        raise InvalidDataError("invalid_role", _("Choose a valid role."), field="roles")
    current = set(
        Membership.objects.select_for_update()
        .filter(institution=institution, user=user)
        .values_list("role", flat=True)
    )
    if not current:
        raise ConflictError("not_member", _("This person is not a member of the institution."))
    removed = current - roles
    if InstitutionRole.INSTITUTION_ADMIN in removed and _admin_count(institution) <= 1:
        raise ConflictError("last_admin", _("The institution needs at least one administrator."))
    require_license(institution)
    for role in roles - current:
        check_seat(institution, user, role)
        grant_role(institution, user, role, actor=actor)
    if removed:
        for membership in Membership.objects.filter(
            institution=institution, user=user, role__in=removed
        ):
            audit.record(
                actor,
                AuditAction.ROLE_REVOKED,
                membership,
                changes={"institution": str(institution.pk), "role": membership.role},
            )
            membership.delete()
        _drop_enrollments(institution, user, removed)
    return roles


@transaction.atomic
def remove_member(actor: Any, institution: Institution, user: User) -> None:
    ensure_active(institution)
    memberships = list(
        Membership.objects.select_for_update().filter(institution=institution, user=user)
    )
    if not memberships:
        raise ConflictError("not_member", _("This person is not a member of the institution."))
    roles = {membership.role for membership in memberships}
    if InstitutionRole.INSTITUTION_ADMIN in roles and _admin_count(institution) <= 1:
        raise ConflictError("last_admin", _("The institution needs at least one administrator."))
    for membership in memberships:
        audit.record(
            actor,
            AuditAction.ROLE_REVOKED,
            membership,
            changes={"institution": str(institution.pk), "role": membership.role},
        )
        membership.delete()
    # Fuera de la institución, fuera de todos sus cursos (ADR 0047).
    Enrollment.objects.filter(course__institution=institution, user=user).delete()


def institution_admin_institutions(user: User):
    return Institution.objects.filter(
        Q(memberships__user=user, memberships__role=InstitutionRole.INSTITUTION_ADMIN)
    ).distinct()
