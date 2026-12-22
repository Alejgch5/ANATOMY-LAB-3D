"""Plataforma universitaria (Fase 8; ADR 0045, 0046 y 0047).

- ``Institution`` (institutions): universidad o centro. La crea la administración del sistema.
- ``Membership`` (memberships): rol de una persona en una institución (STUDENT, TEACHER o
  INSTITUTION_ADMIN). Una fila por rol.
- ``Invitation`` (institution_invitations): invitación a un correo con un rol; se acepta con la
  sesión de ese correo, verificado.
- ``Course`` (courses): asignatura de una institución, con su código de inscripción.
- ``Enrollment`` (enrollments): docentes y estudiantes de un curso, con el grupo.
- ``CourseGroup`` (course_groups): grupos dentro de un curso (comisiones, prácticas).
- ``CourseModule`` (course_modules) y ``CourseItem`` (course_items): contenido del curso; cada
  elemento es una actividad publicada o una evaluación del curso.

Los datos de los estudiantes solo los ven sus docentes, y solo los del curso (ADR 0047).
"""

import re
import secrets
import uuid

from django.conf import settings
from django.contrib.postgres.fields import ArrayField
from django.core.exceptions import ValidationError
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models
from django.db.models import Q
from django.utils import timezone
from django.utils.translation import gettext_lazy as _

from apps.assessments.choices import AssessmentMode
from apps.assessments.models import Assessment
from apps.core.models import TimeStampedModel
from apps.learning.models import LearningItem

from .choices import (
    CourseItemKind,
    CourseRole,
    CourseStatus,
    InstitutionRole,
    InvitationStatus,
    ResultsVisibility,
)

DOMAIN_RE = re.compile(r"^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$")
# Código de inscripción: sin los caracteres que se confunden (0/O, 1/I/L).
JOIN_CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"
JOIN_CODE_LENGTH = 8
MAX_ATTEMPTS_LIMIT = 20


def normalize_domain(value: str) -> str:
    return value.strip().lower().lstrip("@")


def new_join_code() -> str:
    return "".join(secrets.choice(JOIN_CODE_ALPHABET) for _ in range(JOIN_CODE_LENGTH))


def normalize_join_code(value: str) -> str:
    """El código se acepta con espacios, guiones o en minúsculas."""
    return re.sub(r"[\s-]", "", value).upper()


class Institution(TimeStampedModel):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    name = models.CharField(_("name"), max_length=200)
    country = models.CharField(
        _("country"),
        max_length=2,
        blank=True,
        help_text=_("ISO 3166-1 alpha-2 code (for example, ES or MX)."),
    )
    website = models.URLField(_("website"), blank=True)
    email_domains = ArrayField(
        models.CharField(max_length=253),
        default=list,
        blank=True,
        verbose_name=_("email domains"),
        help_text=_(
            "If set, joining a course with its code requires a verified email address of one "
            "of these domains (or their subdomains)."
        ),
    )
    is_active = models.BooleanField(
        _("active"),
        default=True,
        help_text=_("An inactive institution can be consulted but admits no changes."),
    )
    is_fictitious = models.BooleanField(_("fictitious data"), default=False)

    class Meta:
        db_table = "institutions"
        ordering = ["name"]
        verbose_name = _("institution")
        verbose_name_plural = _("institutions")

    def __str__(self) -> str:
        return self.name

    def clean(self) -> None:
        super().clean()
        self.country = self.country.strip().upper()
        if self.country and not re.fullmatch(r"[A-Z]{2}", self.country):
            raise ValidationError({"country": _("Use the two-letter ISO 3166-1 code.")})
        domains = []
        for value in self.email_domains or []:
            domain = normalize_domain(value)
            if not DOMAIN_RE.match(domain):
                raise ValidationError(
                    {"email_domains": _("“%(domain)s” is not a valid domain.") % {"domain": value}}
                )
            if domain not in domains:
                domains.append(domain)
        self.email_domains = domains

    def allows_email(self, email: str) -> bool:
        """True si el correo es de uno de los dominios de la institución (o no hay dominios)."""
        if not self.email_domains:
            return True
        domain = email.rsplit("@", 1)[-1].lower()
        return any(
            domain == allowed or domain.endswith(f".{allowed}") for allowed in self.email_domains
        )


class Membership(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    institution = models.ForeignKey(
        Institution,
        on_delete=models.CASCADE,
        related_name="memberships",
        verbose_name=_("institution"),
    )
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="memberships",
        verbose_name=_("user"),
    )
    role = models.CharField(_("role"), max_length=32, choices=InstitutionRole.choices)
    created_at = models.DateTimeField(_("created at"), auto_now_add=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
        verbose_name=_("created by"),
    )

    class Meta:
        db_table = "memberships"
        ordering = ["institution__name", "role"]
        verbose_name = _("membership")
        verbose_name_plural = _("memberships")
        constraints = [
            models.UniqueConstraint(
                fields=["institution", "user", "role"], name="memberships_unique_role"
            )
        ]

    def __str__(self) -> str:
        return f"{self.user} · {self.institution} · {self.get_role_display()}"


class Invitation(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    institution = models.ForeignKey(
        Institution,
        on_delete=models.CASCADE,
        related_name="invitations",
        verbose_name=_("institution"),
    )
    email = models.EmailField(_("email address"))
    role = models.CharField(_("role"), max_length=32, choices=InstitutionRole.choices)
    invited_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
        verbose_name=_("invited by"),
    )
    created_at = models.DateTimeField(_("created at"), auto_now_add=True)
    expires_at = models.DateTimeField(_("expires at"))
    accepted_at = models.DateTimeField(_("accepted at"), null=True, blank=True)
    accepted_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
        verbose_name=_("accepted by"),
    )
    declined_at = models.DateTimeField(_("declined at"), null=True, blank=True)
    revoked_at = models.DateTimeField(_("revoked at"), null=True, blank=True)

    class Meta:
        db_table = "institution_invitations"
        ordering = ["-created_at"]
        verbose_name = _("invitation")
        verbose_name_plural = _("invitations")
        constraints = [
            # Una sola invitación abierta por correo y rol en cada institución.
            models.UniqueConstraint(
                fields=["institution", "email", "role"],
                condition=Q(
                    accepted_at__isnull=True, declined_at__isnull=True, revoked_at__isnull=True
                ),
                name="institution_invitations_one_open",
            )
        ]
        indexes = [models.Index(fields=["email"], name="institution_invitations_email")]

    def __str__(self) -> str:
        return f"{self.email} · {self.institution} · {self.get_role_display()}"

    def save(self, *args, **kwargs) -> None:
        self.email = self.email.strip().lower()
        super().save(*args, **kwargs)

    def status(self, now=None) -> str:
        if self.accepted_at:
            return InvitationStatus.ACCEPTED
        if self.declined_at:
            return InvitationStatus.DECLINED
        if self.revoked_at:
            return InvitationStatus.REVOKED
        if (now or timezone.now()) >= self.expires_at:
            return InvitationStatus.EXPIRED
        return InvitationStatus.PENDING


class Course(TimeStampedModel):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    institution = models.ForeignKey(
        Institution,
        on_delete=models.CASCADE,
        related_name="courses",
        verbose_name=_("institution"),
    )
    title = models.CharField(_("title"), max_length=200)
    code = models.CharField(
        _("subject code"), max_length=40, blank=True, help_text=_("For example, ANAT-101.")
    )
    term = models.CharField(
        _("academic term"), max_length=80, blank=True, help_text=_("For example, 2026-2027.")
    )
    description = models.TextField(_("description"), blank=True)
    status = models.CharField(
        _("status"), max_length=8, choices=CourseStatus.choices, default=CourseStatus.DRAFT
    )
    join_code = models.CharField(
        _("join code"), max_length=JOIN_CODE_LENGTH, unique=True, default=new_join_code
    )
    join_enabled = models.BooleanField(
        _("joining with the code enabled"),
        default=True,
        help_text=_("Students can join an active course with its code."),
    )
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
        verbose_name=_("created by"),
    )

    class Meta:
        db_table = "courses"
        ordering = ["institution__name", "title"]
        verbose_name = _("course")
        verbose_name_plural = _("courses")

    def __str__(self) -> str:
        return f"{self.title} ({self.institution})"

    @property
    def is_fictitious(self) -> bool:
        return self.institution.is_fictitious


class CourseGroup(TimeStampedModel):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    course = models.ForeignKey(
        Course, on_delete=models.CASCADE, related_name="groups", verbose_name=_("course")
    )
    name = models.CharField(_("name"), max_length=100)

    class Meta:
        db_table = "course_groups"
        ordering = ["name"]
        verbose_name = _("course group")
        verbose_name_plural = _("course groups")
        constraints = [
            models.UniqueConstraint(fields=["course", "name"], name="course_groups_unique_name")
        ]

    def __str__(self) -> str:
        return self.name


class Enrollment(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    course = models.ForeignKey(
        Course, on_delete=models.CASCADE, related_name="enrollments", verbose_name=_("course")
    )
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="enrollments",
        verbose_name=_("user"),
    )
    role = models.CharField(_("role"), max_length=8, choices=CourseRole.choices)
    group = models.ForeignKey(
        CourseGroup,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="enrollments",
        verbose_name=_("group"),
    )
    created_at = models.DateTimeField(_("joined at"), auto_now_add=True)
    added_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
        verbose_name=_("added by"),
        help_text=_("Empty when the student joined with the code."),
    )

    class Meta:
        db_table = "enrollments"
        ordering = ["course", "role", "user__last_name", "user__first_name"]
        verbose_name = _("enrollment")
        verbose_name_plural = _("enrollments")
        constraints = [
            models.UniqueConstraint(fields=["course", "user"], name="enrollments_unique_user"),
            models.CheckConstraint(
                condition=Q(role=CourseRole.STUDENT) | Q(group__isnull=True),
                name="enrollments_only_students_in_groups",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.user} · {self.course} · {self.get_role_display()}"

    def clean(self) -> None:
        super().clean()
        if self.group_id and self.group.course_id != self.course_id:
            raise ValidationError({"group": _("The group belongs to another course.")})


class CourseModule(TimeStampedModel):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    course = models.ForeignKey(
        Course, on_delete=models.CASCADE, related_name="modules", verbose_name=_("course")
    )
    title = models.CharField(_("title"), max_length=200)
    description = models.TextField(_("description"), blank=True)
    position = models.PositiveSmallIntegerField(_("position"), default=0)

    class Meta:
        db_table = "course_modules"
        ordering = ["position", "created_at"]
        verbose_name = _("course module")
        verbose_name_plural = _("course modules")

    def __str__(self) -> str:
        return self.title


class CourseItem(TimeStampedModel):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    module = models.ForeignKey(
        CourseModule, on_delete=models.CASCADE, related_name="items", verbose_name=_("module")
    )
    position = models.PositiveSmallIntegerField(_("position"), default=0)
    kind = models.CharField(_("type"), max_length=12, choices=CourseItemKind.choices)
    activity = models.ForeignKey(
        LearningItem,
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="course_items",
        verbose_name=_("learning activity"),
    )
    assessment = models.OneToOneField(
        Assessment,
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="course_item",
        verbose_name=_("course assessment"),
    )
    notes = models.TextField(
        _("teacher's notes"),
        blank=True,
        help_text=_("Instructions from the teacher, shown as such to the students."),
    )
    available_from = models.DateTimeField(_("available from"), null=True, blank=True)
    due_at = models.DateTimeField(
        _("due date"),
        null=True,
        blank=True,
        help_text=_("Assessments cannot be started after this date."),
    )
    max_attempts = models.PositiveSmallIntegerField(
        _("maximum attempts"),
        null=True,
        blank=True,
        validators=[MinValueValidator(1), MaxValueValidator(MAX_ATTEMPTS_LIMIT)],
        help_text=_("Empty: no limit."),
    )
    results_visibility = models.CharField(
        _("results"),
        max_length=12,
        choices=ResultsVisibility.choices,
        default=ResultsVisibility.IMMEDIATE,
    )
    groups = models.ManyToManyField(
        CourseGroup,
        blank=True,
        related_name="items",
        db_table="course_item_groups",
        verbose_name=_("groups"),
        help_text=_("Empty: for the whole course."),
    )

    class Meta:
        db_table = "course_items"
        ordering = ["position", "created_at"]
        verbose_name = _("course item")
        verbose_name_plural = _("course items")
        constraints = [
            models.CheckConstraint(
                condition=(
                    Q(
                        kind=CourseItemKind.ACTIVITY,
                        activity__isnull=False,
                        assessment__isnull=True,
                    )
                    | Q(
                        kind=CourseItemKind.ASSESSMENT,
                        activity__isnull=True,
                        assessment__isnull=False,
                    )
                ),
                name="course_items_kind_target",
            ),
        ]

    def __str__(self) -> str:
        target = self.assessment if self.assessment_id else self.activity
        return f"{self.get_kind_display()} · {target}"

    def clean(self) -> None:
        super().clean()
        errors: dict[str, list[str]] = {}
        if self.available_from and self.due_at and self.due_at <= self.available_from:
            errors["due_at"] = [_("The due date must be after the opening date.")]
        if self.kind == CourseItemKind.ACTIVITY:
            if self.max_attempts is not None:
                errors["max_attempts"] = [_("Only assessments have attempts.")]
            if self.results_visibility != ResultsVisibility.IMMEDIATE:
                errors["results_visibility"] = [_("Only assessments have results.")]
        if self.results_visibility == ResultsVisibility.AFTER_CLOSE:
            if self.due_at is None:
                errors.setdefault("results_visibility", []).append(
                    _("Results at the close need a due date.")
                )
            if self.assessment_id and self.assessment.mode != AssessmentMode.EXAM:
                errors.setdefault("results_visibility", []).append(
                    _("Only exams can show the results at the close: practice gives feedback.")
                )
        if errors:
            raise ValidationError(errors)

    def is_open(self, now=None) -> bool:
        now = now or timezone.now()
        if self.available_from and now < self.available_from:
            return False
        return not (self.due_at and now >= self.due_at)

    def results_available_at(self):
        """Hora a la que los estudiantes ven los resultados de sus intentos (o None)."""
        if self.results_visibility == ResultsVisibility.AFTER_CLOSE:
            return self.due_at
        return None
