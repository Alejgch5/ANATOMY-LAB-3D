"""Quién puede hacer qué en la plataforma universitaria (ADR 0045, 0046 y 0047).

La autorización se decide aquí, en el backend; la web solo oculta lo que no se puede usar.
SYSTEM_ADMIN y los superusuarios pueden hacerlo todo, como en el resto de la API.
"""

from typing import Any

from django.conf import settings

from apps.accounts.roles import RoleCode

from .choices import CourseRole, CourseStatus, InstitutionRole
from .models import Course, Enrollment, Institution, Membership


def fictitious_allowed() -> bool:
    return bool(settings.ANATOMY_ALLOW_FICTITIOUS_CONTENT)


def is_system_admin(user: Any) -> bool:
    return bool(user and user.is_authenticated and user.has_role(RoleCode.SYSTEM_ADMIN))


def institution_roles(user: Any, institution: Institution) -> set[str]:
    if not (user and user.is_authenticated):
        return set()
    return set(
        Membership.objects.filter(user=user, institution=institution).values_list("role", flat=True)
    )


def is_member(user: Any, institution: Institution) -> bool:
    return is_system_admin(user) or bool(institution_roles(user, institution))


def is_institution_admin(user: Any, institution: Institution) -> bool:
    return is_system_admin(user) or (
        InstitutionRole.INSTITUTION_ADMIN in institution_roles(user, institution)
    )


def can_create_courses(user: Any, institution: Institution) -> bool:
    return is_system_admin(user) or bool(
        institution_roles(user, institution)
        & {InstitutionRole.TEACHER, InstitutionRole.INSTITUTION_ADMIN}
    )


def course_role(user: Any, course: Course) -> str | None:
    if not (user and user.is_authenticated):
        return None
    return (
        Enrollment.objects.filter(user=user, course=course).values_list("role", flat=True).first()
    )


def can_teach(user: Any, course: Course) -> bool:
    """Docentes del curso: contenido, grupos, estudiantes, calificaciones y estadísticas."""
    return is_system_admin(user) or course_role(user, course) == CourseRole.TEACHER


def can_administer(user: Any, course: Course) -> bool:
    """Datos generales del curso y sus docentes: sus docentes y la administración."""
    return can_teach(user, course) or is_institution_admin(user, course.institution)


def can_view(user: Any, course: Course) -> bool:
    if can_administer(user, course):
        return True
    return course_role(user, course) == CourseRole.STUDENT and course.status != CourseStatus.DRAFT


def visible_institutions(user: Any):
    """Instituciones de las que el usuario es miembro (todas, para SYSTEM_ADMIN)."""
    queryset = Institution.objects.all()
    if not fictitious_allowed():
        queryset = queryset.filter(is_fictitious=False)
    if is_system_admin(user):
        return queryset
    return queryset.filter(memberships__user=user).distinct()


def visible_courses(user: Any):
    """Cursos en los que el usuario es docente o estudiante (los borradores, solo docentes)."""
    queryset = Course.objects.select_related("institution")
    if not fictitious_allowed():
        queryset = queryset.filter(institution__is_fictitious=False)
    teaching = queryset.filter(enrollments__user=user, enrollments__role=CourseRole.TEACHER)
    learning = queryset.filter(
        enrollments__user=user, enrollments__role=CourseRole.STUDENT
    ).exclude(status=CourseStatus.DRAFT)
    return (teaching | learning).distinct()
