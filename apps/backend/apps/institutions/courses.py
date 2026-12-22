"""Cursos, grupos, contenido y evaluaciones del curso (ADR 0046).

Los permisos se comprueban aquí (``access``); las vistas solo traducen errores. Los cursos
archivados y los de instituciones desactivadas no admiten cambios en su contenido.
"""

import uuid
from typing import Any

from django.core.exceptions import ValidationError
from django.db import IntegrityError, transaction
from django.db.models import Max
from django.utils import timezone
from django.utils.translation import gettext_lazy as _

from apps.accounts.models import User
from apps.assessments import services as assessment_services
from apps.assessments.choices import AssessmentScope, AttemptStatus
from apps.assessments.models import Assessment, Attempt
from apps.core import audit
from apps.core.models import AuditAction
from apps.learning.models import PublishedLearningItem

from . import access
from .choices import CourseItemKind, CourseRole, CourseStatus, InstitutionRole
from .errors import ConflictError, ForbiddenError, InvalidDataError
from .licensing import check_seat, require_license
from .membership import ensure_active, grant_role
from .models import (
    Course,
    CourseGroup,
    CourseItem,
    CourseModule,
    Enrollment,
    Institution,
    Membership,
    new_join_code,
    normalize_join_code,
)

COURSE_FIELDS = ("title", "code", "term", "description", "status", "join_enabled")
ITEM_FIELDS = ("notes", "available_from", "due_at", "max_attempts", "results_visibility")
ASSESSMENT_FIELDS = (
    "kinds",
    "system_codes",
    "region_codes",
    "asset",
    "question_count",
    "mode",
    "time_limit_minutes",
    "station_seconds",
    "passing_percent",
)


def _require(allowed: bool, message: Any = None) -> None:
    if not allowed:
        raise ForbiddenError(
            "permission_denied", message or _("You do not have permission to do this.")
        )


def ensure_editable(course: Course) -> None:
    ensure_active(course.institution)
    require_license(course.institution)
    if course.status == CourseStatus.ARCHIVED:
        raise ConflictError(
            "course_archived", _("The course is archived: reactivate it to edit it.")
        )


# --- Cursos ----------------------------------------------------------------------------------


@transaction.atomic
def create_course(actor: User, institution: Institution, data: dict[str, Any]) -> Course:
    ensure_active(institution)
    _require(access.can_create_courses(actor, institution))
    require_license(institution)
    course = Course(institution=institution, created_by=actor)
    for field in COURSE_FIELDS:
        if field in data:
            setattr(course, field, data[field])
    course.full_clean(exclude=["join_code"])
    course.save()
    Enrollment.objects.create(course=course, user=actor, role=CourseRole.TEACHER, added_by=actor)
    audit.record(actor, AuditAction.CREATE, course, changes={"title": course.title})
    return course


@transaction.atomic
def update_course(actor: User, course: Course, data: dict[str, Any]) -> Course:
    ensure_active(course.institution)
    _require(access.can_administer(actor, course))
    require_license(course.institution)
    changes = {}
    for field in COURSE_FIELDS:
        if field in data and getattr(course, field) != data[field]:
            changes[field] = data[field]
            setattr(course, field, data[field])
    if changes:
        course.full_clean(exclude=["join_code"])
        course.save()
        audit.record(actor, AuditAction.UPDATE, course, changes=changes)
    return course


@transaction.atomic
def regenerate_join_code(actor: User, course: Course) -> Course:
    ensure_editable(course)
    _require(access.can_teach(actor, course))
    for _attempt in range(5):
        course.join_code = new_join_code()
        try:
            with transaction.atomic():
                course.save(update_fields=["join_code", "updated_at"])
        except IntegrityError:  # coincidencia improbable con otro curso
            continue
        audit.record(actor, AuditAction.UPDATE, course, changes={"join_code": "regenerated"})
        return course
    raise ConflictError("join_code_unavailable", _("Try again in a moment."))


@transaction.atomic
def join_course(user: User, code: str) -> Enrollment:
    """Un estudiante entra en un curso activo con su código (ADR 0045 y 0046)."""
    course = (
        Course.objects.select_related("institution")
        .filter(join_code=normalize_join_code(code))
        .first()
    )
    if course is None or (course.institution.is_fictitious and not access.fictitious_allowed()):
        raise InvalidDataError("invalid_code", _("No course has this code."), field="code")
    institution = course.institution
    if not institution.is_active or course.status != CourseStatus.ACTIVE or not course.join_enabled:
        raise ConflictError("joining_closed", _("This course is not admitting students now."))
    require_license(institution)
    if institution.email_domains:
        if not user.email_verified:
            raise ForbiddenError(
                "email_not_verified",
                _("Confirm your email address to join the courses of this institution."),
            )
        if not institution.allows_email(user.email):
            raise ForbiddenError(
                "email_domain",
                _("This course is only for email addresses of %(domains)s.")
                % {"domains": ", ".join(institution.email_domains)},
            )
    enrollment = Enrollment.objects.filter(course=course, user=user).first()
    if enrollment is not None:
        if enrollment.role == CourseRole.TEACHER:
            raise ConflictError("already_teacher", _("You already teach this course."))
        return enrollment
    check_seat(institution, user, InstitutionRole.STUDENT)
    enrollment = Enrollment.objects.create(course=course, user=user, role=CourseRole.STUDENT)
    grant_role(institution, user, InstitutionRole.STUDENT, actor=user)
    audit.record(user, AuditAction.CREATE, enrollment, changes={"joined_with_code": True})
    return enrollment


@transaction.atomic
def leave_course(user: User, course: Course) -> None:
    enrollment = Enrollment.objects.filter(
        course=course, user=user, role=CourseRole.STUDENT
    ).first()
    if enrollment is None:
        raise ConflictError("not_enrolled", _("You are not a student of this course."))
    audit.record(user, AuditAction.DELETE, enrollment, changes={"left": True})
    enrollment.delete()


# --- Docentes y estudiantes ----------------------------------------------------------------


@transaction.atomic
def add_teacher(actor: User, course: Course, user: User) -> Enrollment:
    ensure_editable(course)
    _require(access.can_administer(actor, course))
    if not Membership.objects.filter(
        institution=course.institution, user=user, role=InstitutionRole.TEACHER
    ).exists():
        raise InvalidDataError(
            "not_a_teacher",
            _("Only teachers of the institution can teach its courses."),
            field="user",
        )
    enrollment = Enrollment.objects.filter(course=course, user=user).first()
    if enrollment is not None:
        if enrollment.role == CourseRole.TEACHER:
            return enrollment
        raise ConflictError("already_student", _("This person is a student of the course."))
    enrollment = Enrollment.objects.create(
        course=course, user=user, role=CourseRole.TEACHER, added_by=actor
    )
    audit.record(actor, AuditAction.CREATE, enrollment, changes={"role": CourseRole.TEACHER})
    return enrollment


@transaction.atomic
def remove_teacher(actor: User, course: Course, user: User) -> None:
    ensure_active(course.institution)
    _require(access.can_administer(actor, course))
    teachers = Enrollment.objects.select_for_update().filter(course=course, role=CourseRole.TEACHER)
    enrollment = teachers.filter(user=user).first()
    if enrollment is None:
        raise ConflictError("not_teacher", _("This person does not teach the course."))
    if teachers.count() <= 1:
        raise ConflictError("last_teacher", _("The course needs at least one teacher."))
    audit.record(actor, AuditAction.DELETE, enrollment, changes={"role": CourseRole.TEACHER})
    enrollment.delete()


def _student(course: Course, user_id: Any) -> Enrollment:
    enrollment = (
        Enrollment.objects.select_related("user")
        .filter(course=course, user_id=user_id, role=CourseRole.STUDENT)
        .first()
    )
    if enrollment is None:
        raise ConflictError("not_enrolled", _("This person is not a student of the course."))
    return enrollment


@transaction.atomic
def remove_student(actor: User, course: Course, user_id: Any) -> None:
    ensure_active(course.institution)
    _require(access.can_teach(actor, course))
    enrollment = _student(course, user_id)
    audit.record(actor, AuditAction.DELETE, enrollment, changes={"removed": True})
    enrollment.delete()


@transaction.atomic
def set_student_group(
    actor: User, course: Course, user_id: Any, group: CourseGroup | None
) -> Enrollment:
    ensure_editable(course)
    _require(access.can_teach(actor, course))
    if group is not None and group.course_id != course.id:
        raise InvalidDataError(
            "invalid_group", _("The group belongs to another course."), field="group"
        )
    enrollment = _student(course, user_id)
    enrollment.group = group
    enrollment.save(update_fields=["group"])
    return enrollment


# --- Grupos ----------------------------------------------------------------------------------


def _group_name_taken(course: Course, name: str, exclude: Any = None) -> bool:
    queryset = CourseGroup.objects.filter(course=course, name__iexact=name.strip())
    if exclude is not None:
        queryset = queryset.exclude(pk=exclude)
    return queryset.exists()


@transaction.atomic
def create_group(actor: User, course: Course, name: str) -> CourseGroup:
    ensure_editable(course)
    _require(access.can_teach(actor, course))
    name = name.strip()
    if not name:
        raise InvalidDataError("name_required", _("Write a name."), field="name")
    if _group_name_taken(course, name):
        raise InvalidDataError(
            "name_taken", _("There is already a group with that name."), field="name"
        )
    group = CourseGroup.objects.create(course=course, name=name)
    audit.record(actor, AuditAction.CREATE, group)
    return group


@transaction.atomic
def rename_group(actor: User, group: CourseGroup, name: str) -> CourseGroup:
    ensure_editable(group.course)
    _require(access.can_teach(actor, group.course))
    name = name.strip()
    if not name:
        raise InvalidDataError("name_required", _("Write a name."), field="name")
    if _group_name_taken(group.course, name, exclude=group.pk):
        raise InvalidDataError(
            "name_taken", _("There is already a group with that name."), field="name"
        )
    group.name = name
    group.save(update_fields=["name", "updated_at"])
    return group


@transaction.atomic
def delete_group(actor: User, group: CourseGroup) -> None:
    ensure_editable(group.course)
    _require(access.can_teach(actor, group.course))
    audit.record(actor, AuditAction.DELETE, group)
    group.delete()  # los estudiantes quedan sin grupo; los elementos, sin ese grupo


# --- Módulos ---------------------------------------------------------------------------------


def _renumber(rows: list[Any]) -> None:
    for position, row in enumerate(rows):
        if row.position != position:
            row.position = position
            row.save(update_fields=["position"])


@transaction.atomic
def create_module(actor: User, course: Course, data: dict[str, Any]) -> CourseModule:
    ensure_editable(course)
    _require(access.can_teach(actor, course))
    last = course.modules.aggregate(last=Max("position"))["last"]
    module = CourseModule(
        course=course,
        title=data.get("title", "").strip(),
        description=data.get("description", ""),
        position=0 if last is None else last + 1,
    )
    module.full_clean()
    module.save()
    return module


@transaction.atomic
def update_module(actor: User, module: CourseModule, data: dict[str, Any]) -> CourseModule:
    course = module.course
    ensure_editable(course)
    _require(access.can_teach(actor, course))
    for field in ("title", "description"):
        if field in data:
            setattr(module, field, data[field].strip() if field == "title" else data[field])
    module.full_clean()
    module.save()
    if "position" in data:
        modules = [row for row in course.modules.select_for_update() if row.pk != module.pk]
        modules.insert(max(0, min(int(data["position"]), len(modules))), module)
        _renumber(modules)
    return module


def _delete_items(items: list[CourseItem]) -> None:
    for item in items:
        assessment = item.assessment
        item.delete()
        # Los intentos son de los estudiantes: si los hay, la evaluación se conserva para
        # que sigan en su historial (sin el curso).
        if assessment is not None and not assessment.attempts.exists():
            assessment.delete()


@transaction.atomic
def delete_module(actor: User, module: CourseModule) -> None:
    course = module.course
    ensure_editable(course)
    _require(access.can_teach(actor, course))
    _delete_items(list(module.items.select_related("assessment")))
    module.delete()
    _renumber(list(course.modules.all()))


# --- Elementos -------------------------------------------------------------------------------


def published_activity(kind: str, slug: str, institution: Institution) -> PublishedLearningItem:
    published = PublishedLearningItem.objects.filter(kind=kind, slug=slug).first()
    if published is None or published.is_fictitious != institution.is_fictitious:
        raise InvalidDataError(
            "activity_not_found",
            _("There is no published activity with that identifier."),
            field="activity",
        )
    return published


def _next_item_position(module: CourseModule) -> int:
    last = module.items.aggregate(last=Max("position"))["last"]
    return 0 if last is None else last + 1


def _apply_item_fields(item: CourseItem, data: dict[str, Any], course: Course) -> None:
    for field in ITEM_FIELDS:
        if field in data:
            setattr(item, field, data[field])


def _set_groups(item: CourseItem, course: Course, groups: list[CourseGroup] | None) -> None:
    if groups is None:
        return
    if any(group.course_id != course.id for group in groups):
        raise InvalidDataError(
            "invalid_group", _("A group belongs to another course."), field="groups"
        )
    item.groups.set(groups)


@transaction.atomic
def add_activity_item(
    actor: User, module: CourseModule, kind: str, slug: str, data: dict[str, Any]
) -> CourseItem:
    course = module.course
    ensure_editable(course)
    _require(access.can_teach(actor, course))
    published = published_activity(kind, slug, course.institution)
    item = CourseItem(
        module=module,
        position=_next_item_position(module),
        kind=CourseItemKind.ACTIVITY,
        activity_id=published.item_id,
    )
    _apply_item_fields(item, data, course)
    item.full_clean()
    item.save()
    _set_groups(item, course, data.get("groups"))
    audit.record(actor, AuditAction.CREATE, item, changes={"activity": f"{kind}/{slug}"})
    return item


def _configure_assessment(
    assessment: Assessment, config: dict[str, Any], course: Course
) -> Assessment:
    title = config.get("title", assessment.title_es).strip()
    assessment.title_es = title
    assessment.title_en = title
    assessment.description_es = config.get("description", assessment.description_es)
    assessment.description_en = assessment.description_es
    for field in ASSESSMENT_FIELDS:
        if field in config:
            setattr(assessment, field, config[field])
    assessment.is_fictitious = course.is_fictitious
    assessment.full_clean()
    return assessment


@transaction.atomic
def add_assessment_item(
    actor: User, module: CourseModule, config: dict[str, Any], data: dict[str, Any]
) -> CourseItem:
    course = module.course
    ensure_editable(course)
    _require(access.can_teach(actor, course))
    now = timezone.now()
    assessment = Assessment(
        slug=f"curso-{uuid.uuid4().hex[:16]}",
        scope=AssessmentScope.COURSE,
        is_published=True,
        published_at=now,
        created_by=actor,
    )
    _configure_assessment(assessment, config, course)
    assessment.save()
    item = CourseItem(
        module=module,
        position=_next_item_position(module),
        kind=CourseItemKind.ASSESSMENT,
        assessment=assessment,
    )
    _apply_item_fields(item, data, course)
    item.full_clean()
    item.save()
    _set_groups(item, course, data.get("groups"))
    audit.record(actor, AuditAction.CREATE, item, changes={"assessment": assessment.title_es})
    return item


@transaction.atomic
def update_item(
    actor: User,
    item: CourseItem,
    data: dict[str, Any],
    config: dict[str, Any] | None = None,
) -> CourseItem:
    course = item.module.course
    ensure_editable(course)
    _require(access.can_teach(actor, course))
    if config:
        if item.kind != CourseItemKind.ASSESSMENT:
            raise InvalidDataError(
                "not_assessment", _("Only assessments have a configuration."), field="assessment"
            )
        locked = set(config) - {"title", "description", "time_limit_minutes"}
        if locked and item.assessment.attempts.exists():
            raise ConflictError(
                "has_attempts",
                _(
                    "Students have already taken this assessment: only its title, description "
                    "and time can change."
                ),
            )
        _configure_assessment(item.assessment, config, course).save()
    _apply_item_fields(item, data, course)
    if "module" in data and data["module"].pk != item.module_id:
        if data["module"].course_id != course.id:
            raise InvalidDataError(
                "invalid_module", _("The module belongs to another course."), field="module"
            )
        item.module = data["module"]
        item.position = _next_item_position(item.module)
    item.full_clean()
    item.save()
    _set_groups(item, course, data.get("groups"))
    if "position" in data:
        siblings = [row for row in item.module.items.select_for_update() if row.pk != item.pk]
        siblings.insert(max(0, min(int(data["position"]), len(siblings))), item)
        _renumber(siblings)
    audit.record(actor, AuditAction.UPDATE, item, changes={**data, **(config or {})})
    return item


@transaction.atomic
def delete_item(actor: User, item: CourseItem) -> None:
    module = item.module
    ensure_editable(module.course)
    _require(access.can_teach(actor, module.course))
    audit.record(actor, AuditAction.DELETE, item)
    _delete_items([item])
    _renumber(list(module.items.all()))


# --- Estudiantes: qué ven y qué pueden empezar -------------------------------------------------


def item_targets(item: CourseItem, group_id: Any) -> bool:
    """True si el elemento va dirigido al grupo del estudiante (o a todo el curso)."""
    group_ids = {group.pk for group in item.groups.all()}
    return not group_ids or group_id in group_ids


def student_enrollment(user: User, course: Course) -> Enrollment | None:
    return Enrollment.objects.filter(course=course, user=user, role=CourseRole.STUDENT).first()


@transaction.atomic
def start_course_attempt(user: User, item: CourseItem) -> Attempt:
    """Empieza (o retoma) un intento de una evaluación del curso (ADR 0046)."""
    course = item.module.course
    enrollment = student_enrollment(user, course)
    if enrollment is None:
        raise ForbiddenError("not_enrolled", _("Only the students of the course can take it."))
    if course.status != CourseStatus.ACTIVE or not course.institution.is_active:
        raise ConflictError("course_not_active", _("The course is not active."))
    require_license(course.institution)
    if item.kind != CourseItemKind.ASSESSMENT:
        raise InvalidDataError("not_assessment", _("This item is not an assessment."))
    if not item_targets(item, enrollment.group_id):
        raise ForbiddenError("not_for_your_group", _("This assessment is for another group."))
    now = timezone.now()
    if item.available_from and now < item.available_from:
        raise ConflictError("not_open_yet", _("This assessment is not open yet."))
    if item.due_at and now >= item.due_at:
        raise ConflictError("closed", _("The deadline for this assessment has passed."))
    assessment = item.assessment
    attempts = Attempt.objects.select_for_update().filter(user=user, assessment=assessment)
    for attempt in attempts.filter(status=AttemptStatus.IN_PROGRESS):
        assessment_services.refresh(attempt, now)
        if attempt.status == AttemptStatus.IN_PROGRESS:
            return attempt  # se retoma el intento abierto
    if item.max_attempts and attempts.count() >= item.max_attempts:
        raise ConflictError("no_attempts_left", _("You have used all your attempts."))
    try:
        return assessment_services.start(
            user,
            assessment_services.settings_of(assessment),
            assessment=assessment,
            deadline_cap=item.due_at,
            results_available_at=item.results_available_at(),
        )
    except assessment_services.NotEnoughContentError as error:
        raise InvalidDataError(error.code, error.message) from error


def validation_messages(error: ValidationError) -> dict[str, list[str]]:
    """Mensajes de una ValidationError de Django por campo (para la API)."""
    if hasattr(error, "error_dict"):
        return {
            field: [str(message) for message in messages]
            for field, messages in error.message_dict.items()
        }
    return {"non_field_errors": [str(message) for message in error.messages]}
