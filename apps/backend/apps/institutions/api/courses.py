"""API de los cursos (/api/v1/courses/; ADR 0046 y 0047).

Un curso que el usuario no puede ver responde 404 (no se revela que existe). Las acciones que
su papel no permite responden 403. Los estudiantes solo ven los elementos dirigidos a su grupo.
"""

from typing import Any

from django.http import HttpResponse
from django.shortcuts import get_object_or_404
from django.utils.text import slugify
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, OpenApiResponse, extend_schema
from rest_framework import exceptions, status
from rest_framework.permissions import IsAuthenticated
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from apps.accounts.models import User
from apps.accounts.permissions import HasVerifiedEmailWhenRequired
from apps.assessments.api.serializers import AttemptSerializer
from apps.subscriptions.entitlements import active_license

from .. import access, courses, grades
from ..choices import CourseItemKind, CourseRole
from ..models import Course, CourseGroup, CourseItem, CourseModule, Enrollment
from . import serializers as s
from .common import ERROR, TAGS_COURSES, translate_errors

PRIVATE = (IsAuthenticated, HasVerifiedEmailWhenRequired)
TAGS = TAGS_COURSES
GROUP = OpenApiParameter(
    "group",
    OpenApiTypes.UUID,
    OpenApiParameter.QUERY,
    required=False,
    description="Filtrar por grupo.",
)


def _course(request: Request, course_id: Any) -> Course:
    course = get_object_or_404(Course.objects.select_related("institution"), pk=course_id)
    if (
        course.institution.is_fictitious and not access.fictitious_allowed()
    ) or not access.can_view(request.user, course):
        raise exceptions.NotFound
    return course


def _teaching(request: Request, course_id: Any) -> Course:
    course = _course(request, course_id)
    if not access.can_teach(request.user, course):
        raise exceptions.PermissionDenied(code="not_course_teacher")
    return course


def _group_filter(request: Request, course: Course) -> Any:
    group_id = request.query_params.get("group")
    if not group_id:
        return None
    group = CourseGroup.objects.filter(course=course, pk=group_id).first()
    if group is None:
        raise exceptions.ValidationError({"group": ["Unknown group."]})
    return group.pk


def course_summaries(user: User, rows: list[Course]) -> list[dict[str, Any]]:
    counts = grades.course_counts(rows)
    roles = dict(
        Enrollment.objects.filter(user=user, course__in=rows).values_list("course_id", "role")
    )
    return s.CourseSummarySerializer(
        [
            {
                "id": course.pk,
                "title": course.title,
                "code": course.code,
                "term": course.term,
                "status": course.status,
                "institution": {
                    "id": course.institution.pk,
                    "name": course.institution.name,
                    "is_fictitious": course.institution.is_fictitious,
                },
                "my_role": roles.get(course.pk),
                "counts": counts.get(course.pk, {"students": 0, "teachers": 0, "items": 0}),
            }
            for course in rows
        ],
        many=True,
    ).data


def course_detail(user: User, course: Course) -> dict[str, Any]:
    teach = access.can_teach(user, course)
    administer = access.can_administer(user, course)
    enrollment = courses.student_enrollment(user, course)
    group_id = enrollment.group_id if enrollment else None
    items = grades.course_items(course)
    modules = list(course.modules.all())
    by_module: dict[Any, list[CourseItem]] = {module.pk: [] for module in modules}
    for item in items:
        if teach or administer or courses.item_targets(item, group_id):
            by_module.setdefault(item.module_id, []).append(item)
    teachers = Enrollment.objects.filter(course=course, role=CourseRole.TEACHER).select_related(
        "user"
    )
    groups = CourseGroup.objects.filter(course=course)
    if not (teach or administer):
        groups = groups.filter(pk=group_id) if group_id else groups.none()
    group_rows = [
        {
            "id": group.pk,
            "name": group.name,
            "student_count": group.enrollments.filter(role=CourseRole.STUDENT).count(),
        }
        for group in groups
    ]
    summary = course_summaries(user, [course])[0]
    return {
        **summary,
        "description": course.description,
        "join_enabled": course.join_enabled,
        "join_code": course.join_code if (teach or administer) else None,
        "teachers": [
            {"id": row.user.pk, "first_name": row.user.first_name, "last_name": row.user.last_name}
            for row in teachers
        ],
        "groups": group_rows,
        "my_group": group_id,
        "can_teach": teach,
        "can_administer": administer,
        # Sin licencia vigente, el curso es de solo lectura (ADR 0050).
        "licensed": active_license(course.institution) is not None,
        "modules": [
            {
                "id": module.pk,
                "title": module.title,
                "description": module.description,
                "position": module.position,
                "items": by_module.get(module.pk, []),
            }
            for module in modules
        ],
    }


def _detail_response(request: Request, course: Course, code: int = status.HTTP_200_OK) -> Response:
    return Response(s.CourseDetailSerializer(course_detail(request.user, course)).data, status=code)


class CourseListView(APIView):
    permission_classes = PRIVATE

    @extend_schema(
        tags=TAGS,
        summary="Mis cursos",
        description=(
            "Los que da el usuario y en los que está inscrito (los borradores, solo docentes)."
        ),
        responses={200: s.CourseSummarySerializer(many=True), 401: ERROR},
    )
    def get(self, request: Request) -> Response:
        rows = list(access.visible_courses(request.user).order_by("title"))
        return Response(course_summaries(request.user, rows))


class JoinCourseView(APIView):
    permission_classes = PRIVATE
    throttle_classes = (ScopedRateThrottle,)
    throttle_scope = "join"

    @extend_schema(
        tags=TAGS,
        summary="Entrar en un curso con su código",
        description=(
            "El estudiante pasa a ser estudiante del curso y de su institución. Si la "
            "institución limita los dominios de correo, exige un correo verificado de esos "
            "dominios (403 email_not_verified o email_domain)."
        ),
        request=s.JoinSerializer,
        responses={200: s.CourseDetailSerializer, 400: ERROR, 403: ERROR, 409: ERROR, 429: ERROR},
    )
    def post(self, request: Request) -> Response:
        serializer = s.JoinSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        with translate_errors():
            enrollment = courses.join_course(request.user, serializer.validated_data["code"])
        return _detail_response(request, enrollment.course)


class CourseDetailView(APIView):
    permission_classes = PRIVATE

    @extend_schema(
        tags=TAGS,
        summary="Un curso con su contenido",
        responses={200: s.CourseDetailSerializer, 401: ERROR, 404: ERROR},
    )
    def get(self, request: Request, course_id) -> Response:
        return _detail_response(request, _course(request, course_id))

    @extend_schema(
        tags=TAGS,
        summary="Cambiar los datos del curso",
        description="Sus docentes y la administración institucional.",
        request=s.CourseWriteSerializer(partial=True),
        responses={200: s.CourseDetailSerializer, 400: ERROR, 403: ERROR, 404: ERROR, 409: ERROR},
    )
    def patch(self, request: Request, course_id) -> Response:
        course = _course(request, course_id)
        serializer = s.CourseWriteSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        with translate_errors():
            courses.update_course(request.user, course, serializer.validated_data)
        return _detail_response(request, course)


class CourseJoinCodeView(APIView):
    permission_classes = PRIVATE

    @extend_schema(
        tags=TAGS,
        summary="Generar otro código de inscripción",
        request=None,
        responses={200: s.CourseDetailSerializer, 403: ERROR, 404: ERROR, 409: ERROR},
    )
    def post(self, request: Request, course_id) -> Response:
        course = _course(request, course_id)
        with translate_errors():
            courses.regenerate_join_code(request.user, course)
        return _detail_response(request, course)


class LeaveCourseView(APIView):
    permission_classes = PRIVATE

    @extend_schema(
        tags=TAGS,
        summary="Salir del curso",
        description="Sus docentes dejan de ver los datos del estudiante (ADR 0047).",
        request=None,
        responses={204: None, 404: ERROR, 409: ERROR},
    )
    def post(self, request: Request, course_id) -> Response:
        course = _course(request, course_id)
        with translate_errors():
            courses.leave_course(request.user, course)
        return Response(status=status.HTTP_204_NO_CONTENT)


class CourseTeacherListView(APIView):
    permission_classes = PRIVATE

    @extend_schema(
        tags=TAGS,
        summary="Añadir un docente al curso",
        description="Tiene que ser docente de la institución.",
        request=s.TeacherAddSerializer,
        responses={200: s.CourseDetailSerializer, 400: ERROR, 403: ERROR, 404: ERROR, 409: ERROR},
    )
    def post(self, request: Request, course_id) -> Response:
        course = _course(request, course_id)
        serializer = s.TeacherAddSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = User.objects.filter(pk=serializer.validated_data["user"]).first()
        if user is None:
            raise exceptions.ValidationError({"user": ["Unknown user."]})
        with translate_errors():
            courses.add_teacher(request.user, course, user)
        return _detail_response(request, course)


class CourseTeacherDetailView(APIView):
    permission_classes = PRIVATE

    @extend_schema(
        tags=TAGS,
        summary="Quitar un docente del curso",
        description="Responde 409 last_teacher si es el último.",
        responses={204: None, 403: ERROR, 404: ERROR, 409: ERROR},
    )
    def delete(self, request: Request, course_id, user_id) -> Response:
        course = _course(request, course_id)
        user = get_object_or_404(User, pk=user_id)
        with translate_errors():
            courses.remove_teacher(request.user, course, user)
        return Response(status=status.HTTP_204_NO_CONTENT)


def _student_rows(course: Course, group_id: Any) -> list[dict[str, Any]]:
    rows = []
    for enrollment in grades.students(course, group_id):
        user = enrollment.user
        group = enrollment.group
        rows.append(
            {
                "user": {
                    "id": user.pk,
                    "first_name": user.first_name,
                    "last_name": user.last_name,
                    "email": user.email,
                },
                "group": (
                    {
                        "id": group.pk,
                        "name": group.name,
                        "student_count": group.enrollments.filter(role=CourseRole.STUDENT).count(),
                    }
                    if group
                    else None
                ),
                "joined_at": enrollment.created_at,
            }
        )
    return rows


class CourseStudentListView(APIView):
    permission_classes = PRIVATE

    @extend_schema(
        tags=TAGS,
        summary="Estudiantes del curso",
        description="Solo sus docentes.",
        parameters=[GROUP],
        responses={200: s.StudentSerializer(many=True), 403: ERROR, 404: ERROR},
    )
    def get(self, request: Request, course_id) -> Response:
        course = _teaching(request, course_id)
        return Response(
            s.StudentSerializer(
                _student_rows(course, _group_filter(request, course)), many=True
            ).data
        )


class CourseStudentDetailView(APIView):
    permission_classes = PRIVATE

    @extend_schema(
        tags=TAGS,
        summary="Cambiar de grupo a un estudiante",
        request=s.StudentUpdateSerializer,
        responses={204: None, 400: ERROR, 403: ERROR, 404: ERROR, 409: ERROR},
    )
    def patch(self, request: Request, course_id, user_id) -> Response:
        course = _course(request, course_id)
        serializer = s.StudentUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        group_id = serializer.validated_data["group"]
        group = CourseGroup.objects.filter(pk=group_id).first() if group_id else None
        if group_id and group is None:
            raise exceptions.ValidationError({"group": ["Unknown group."]})
        with translate_errors():
            courses.set_student_group(request.user, course, user_id, group)
        return Response(status=status.HTTP_204_NO_CONTENT)

    @extend_schema(
        tags=TAGS,
        summary="Dar de baja a un estudiante del curso",
        responses={204: None, 403: ERROR, 404: ERROR, 409: ERROR},
    )
    def delete(self, request: Request, course_id, user_id) -> Response:
        course = _course(request, course_id)
        with translate_errors():
            courses.remove_student(request.user, course, user_id)
        return Response(status=status.HTTP_204_NO_CONTENT)


class CourseGroupListView(APIView):
    permission_classes = PRIVATE

    @extend_schema(
        tags=TAGS,
        summary="Crear un grupo",
        request=s.GroupWriteSerializer,
        responses={201: s.GroupSerializer, 400: ERROR, 403: ERROR, 404: ERROR, 409: ERROR},
    )
    def post(self, request: Request, course_id) -> Response:
        course = _course(request, course_id)
        serializer = s.GroupWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        with translate_errors():
            group = courses.create_group(request.user, course, serializer.validated_data["name"])
        return Response(
            s.GroupSerializer({"id": group.pk, "name": group.name, "student_count": 0}).data,
            status=status.HTTP_201_CREATED,
        )


class CourseGroupDetailView(APIView):
    permission_classes = PRIVATE

    def _group(self, request: Request, course_id: Any, group_id: Any) -> CourseGroup:
        course = _course(request, course_id)
        return get_object_or_404(
            CourseGroup.objects.select_related("course__institution"), pk=group_id, course=course
        )

    @extend_schema(
        tags=TAGS,
        summary="Renombrar un grupo",
        request=s.GroupWriteSerializer,
        responses={200: s.GroupSerializer, 400: ERROR, 403: ERROR, 404: ERROR, 409: ERROR},
    )
    def patch(self, request: Request, course_id, group_id) -> Response:
        group = self._group(request, course_id, group_id)
        serializer = s.GroupWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        with translate_errors():
            courses.rename_group(request.user, group, serializer.validated_data["name"])
        count = group.enrollments.filter(role=CourseRole.STUDENT).count()
        return Response(
            s.GroupSerializer({"id": group.pk, "name": group.name, "student_count": count}).data
        )

    @extend_schema(
        tags=TAGS,
        summary="Borrar un grupo",
        description="Sus estudiantes quedan sin grupo y sus elementos, para todo el curso.",
        responses={204: None, 403: ERROR, 404: ERROR, 409: ERROR},
    )
    def delete(self, request: Request, course_id, group_id) -> Response:
        group = self._group(request, course_id, group_id)
        with translate_errors():
            courses.delete_group(request.user, group)
        return Response(status=status.HTTP_204_NO_CONTENT)


class CourseModuleListView(APIView):
    permission_classes = PRIVATE

    @extend_schema(
        tags=TAGS,
        summary="Añadir un módulo",
        request=s.ModuleWriteSerializer,
        responses={201: s.CourseDetailSerializer, 400: ERROR, 403: ERROR, 404: ERROR, 409: ERROR},
    )
    def post(self, request: Request, course_id) -> Response:
        course = _course(request, course_id)
        serializer = s.ModuleWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        with translate_errors():
            courses.create_module(request.user, course, serializer.validated_data)
        return _detail_response(request, course, status.HTTP_201_CREATED)


class CourseModuleDetailView(APIView):
    permission_classes = PRIVATE

    def _module(self, request: Request, course_id: Any, module_id: Any) -> CourseModule:
        course = _course(request, course_id)
        return get_object_or_404(
            CourseModule.objects.select_related("course__institution"), pk=module_id, course=course
        )

    @extend_schema(
        tags=TAGS,
        summary="Cambiar un módulo (título, descripción u orden)",
        request=s.ModuleWriteSerializer(partial=True),
        responses={200: s.CourseDetailSerializer, 400: ERROR, 403: ERROR, 404: ERROR, 409: ERROR},
    )
    def patch(self, request: Request, course_id, module_id) -> Response:
        module = self._module(request, course_id, module_id)
        serializer = s.ModuleWriteSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        with translate_errors():
            courses.update_module(request.user, module, serializer.validated_data)
        return _detail_response(request, module.course)

    @extend_schema(
        tags=TAGS,
        summary="Borrar un módulo y sus elementos",
        responses={204: None, 403: ERROR, 404: ERROR, 409: ERROR},
    )
    def delete(self, request: Request, course_id, module_id) -> Response:
        module = self._module(request, course_id, module_id)
        with translate_errors():
            courses.delete_module(request.user, module)
        return Response(status=status.HTTP_204_NO_CONTENT)


def _groups(course: Course, ids: list[Any] | None) -> list[CourseGroup] | None:
    if ids is None:
        return None
    groups = list(CourseGroup.objects.filter(course=course, pk__in=ids))
    if len(groups) != len(set(ids)):
        raise exceptions.ValidationError({"groups": ["Unknown group."]})
    return groups


class CourseItemListView(APIView):
    permission_classes = PRIVATE

    @extend_schema(
        tags=TAGS,
        summary="Añadir un elemento a un módulo",
        description=(
            "Una actividad publicada (``activity_kind`` y ``activity_slug``) o una evaluación del "
            "curso (``assessment``), con fechas, intentos, resultados y grupos."
        ),
        request=s.CourseItemCreateSerializer,
        responses={201: s.CourseItemSerializer, 400: ERROR, 403: ERROR, 404: ERROR, 409: ERROR},
    )
    def post(self, request: Request, course_id) -> Response:
        course = _course(request, course_id)
        serializer = s.CourseItemCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = dict(serializer.validated_data)
        module = CourseModule.objects.filter(course=course, pk=data.pop("module")).first()
        if module is None:
            raise exceptions.ValidationError({"module": ["Unknown module."]})
        data["groups"] = _groups(course, data.get("groups"))
        kind = data.pop("kind")
        with translate_errors():
            if kind == CourseItemKind.ACTIVITY:
                item = courses.add_activity_item(
                    request.user, module, data.pop("activity_kind"), data.pop("activity_slug"), data
                )
            else:
                item = courses.add_assessment_item(
                    request.user, module, data.pop("assessment"), data
                )
        return Response(s.CourseItemSerializer(item).data, status=status.HTTP_201_CREATED)


class CourseItemDetailView(APIView):
    permission_classes = PRIVATE

    def _item(self, request: Request, course_id: Any, item_id: Any) -> CourseItem:
        course = _course(request, course_id)
        return get_object_or_404(
            CourseItem.objects.select_related(
                "module__course__institution", "assessment", "activity__published"
            ),
            pk=item_id,
            module__course=course,
        )

    @extend_schema(
        tags=TAGS,
        summary="Cambiar un elemento",
        description=(
            "Si ya hay intentos de la evaluación, de su configuración solo cambian el título, la "
            "descripción y el tiempo (409 has_attempts)."
        ),
        request=s.CourseItemUpdateSerializer,
        responses={200: s.CourseItemSerializer, 400: ERROR, 403: ERROR, 404: ERROR, 409: ERROR},
    )
    def patch(self, request: Request, course_id, item_id) -> Response:
        item = self._item(request, course_id, item_id)
        course = item.module.course
        serializer = s.CourseItemUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = dict(serializer.validated_data)
        config = data.pop("assessment", None)
        if "module" in data:
            module = CourseModule.objects.filter(course=course, pk=data["module"]).first()
            if module is None:
                raise exceptions.ValidationError({"module": ["Unknown module."]})
            data["module"] = module
        if "groups" in data:
            data["groups"] = _groups(course, data["groups"])
        with translate_errors():
            item = courses.update_item(request.user, item, data, config)
        return Response(s.CourseItemSerializer(item).data)

    @extend_schema(
        tags=TAGS,
        summary="Quitar un elemento",
        description="Los intentos de una evaluación siguen en el historial de cada estudiante.",
        responses={204: None, 403: ERROR, 404: ERROR, 409: ERROR},
    )
    def delete(self, request: Request, course_id, item_id) -> Response:
        item = self._item(request, course_id, item_id)
        with translate_errors():
            courses.delete_item(request.user, item)
        return Response(status=status.HTTP_204_NO_CONTENT)


class CourseItemAttemptView(APIView):
    permission_classes = PRIVATE

    @extend_schema(
        tags=TAGS,
        summary="Empezar (o retomar) una evaluación del curso",
        description=(
            "Solo los estudiantes del curso a los que va dirigida, dentro de su ventana y con "
            "intentos disponibles. Se contesta y se termina con /assessments/attempts/."
        ),
        request=None,
        responses={201: AttemptSerializer, 400: ERROR, 403: ERROR, 404: ERROR, 409: ERROR},
    )
    def post(self, request: Request, course_id, item_id) -> Response:
        course = _course(request, course_id)
        item = get_object_or_404(
            CourseItem.objects.select_related("module__course__institution", "assessment"),
            pk=item_id,
            module__course=course,
        )
        with translate_errors():
            attempt = courses.start_course_attempt(request.user, item)
        return Response(AttemptSerializer(attempt).data, status=status.HTTP_201_CREATED)


class CourseProgressView(APIView):
    permission_classes = PRIVATE

    @extend_schema(
        tags=TAGS,
        summary="Mi progreso en el curso",
        description=(
            "Estado del estudiante en cada elemento dirigido a su grupo. Las puntuaciones de los "
            "exámenes con los resultados al cerrar aparecen al llegar su fecha límite."
        ),
        responses={200: s.MyProgressEntrySerializer(many=True), 404: ERROR},
    )
    def get(self, request: Request, course_id) -> Response:
        course = _course(request, course_id)
        enrollment = courses.student_enrollment(request.user, course)
        if enrollment is None:
            return Response([])
        cells = grades.student_progress(enrollment)
        return Response(
            s.MyProgressEntrySerializer(
                [{"item": item_id, **cell} for item_id, cell in cells.items()], many=True
            ).data
        )


class GradebookView(APIView):
    permission_classes = PRIVATE

    @extend_schema(
        tags=TAGS,
        summary="Calificaciones del curso",
        description="Solo sus docentes: estudiantes por elementos (ADR 0047).",
        parameters=[GROUP],
        responses={200: s.GradebookSerializer, 403: ERROR, 404: ERROR},
    )
    def get(self, request: Request, course_id) -> Response:
        course = _teaching(request, course_id)
        return Response(
            s.GradebookSerializer(grades.gradebook(course, _group_filter(request, course))).data
        )


class GradebookCsvView(APIView):
    permission_classes = PRIVATE

    @extend_schema(
        tags=TAGS,
        summary="Calificaciones del curso en CSV",
        description="Contiene datos personales de los estudiantes del curso.",
        parameters=[GROUP],
        responses={
            (200, "text/csv"): OpenApiResponse(response=OpenApiTypes.STR),
            403: ERROR,
            404: ERROR,
        },
    )
    def get(self, request: Request, course_id) -> HttpResponse:
        course = _teaching(request, course_id)
        language = getattr(request, "LANGUAGE_CODE", "es") or "es"
        content = grades.gradebook_csv(course, _group_filter(request, course), language)
        response = HttpResponse("\ufeff" + content, content_type="text/csv; charset=utf-8")
        filename = slugify(course.title) or "curso"
        response["Content-Disposition"] = f'attachment; filename="calificaciones-{filename}.csv"'
        return response


class CourseStatisticsView(APIView):
    permission_classes = PRIVATE

    @extend_schema(
        tags=TAGS,
        summary="Estadísticas del curso",
        description="Solo sus docentes: por elemento y de las respuestas a sus evaluaciones.",
        parameters=[GROUP],
        responses={200: s.CourseStatisticsSerializer, 403: ERROR, 404: ERROR},
    )
    def get(self, request: Request, course_id) -> Response:
        course = _teaching(request, course_id)
        return Response(
            s.CourseStatisticsSerializer(
                grades.course_statistics(course, _group_filter(request, course))
            ).data
        )
