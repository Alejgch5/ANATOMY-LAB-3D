"""API de las instituciones (/api/v1/institutions/; ADR 0045 y 0047).

La lista de miembros, las invitaciones y las estadísticas son de la administración
institucional. Las estadísticas son agregadas: no muestran resultados individuales.
"""

from typing import Any

from django.db.models import Min, Q
from django.http import HttpResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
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
from apps.core.pagination import StandardPagination
from apps.subscriptions.entitlements import active_license

from .. import access, grades, membership
from ..choices import CourseRole, InstitutionRole
from ..courses import create_course
from ..licensing import seat_usage
from ..models import Course, Institution, Invitation, Membership
from . import serializers as s
from .common import ERROR, TAGS_INSTITUTIONS, translate_errors
from .courses import course_summaries

PRIVATE = (IsAuthenticated, HasVerifiedEmailWhenRequired)
TAGS = TAGS_INSTITUTIONS


def _institution(request: Request, institution_id: Any) -> Institution:
    return get_object_or_404(access.visible_institutions(request.user), pk=institution_id)


def _admin_institution(request: Request, institution_id: Any) -> Institution:
    institution = _institution(request, institution_id)
    if not access.is_institution_admin(request.user, institution):
        raise exceptions.PermissionDenied(code="not_institution_admin")
    return institution


def license_data(user: User, institution: Institution, roles: set[str]) -> dict[str, Any] | None:
    license_ = active_license(institution)
    staff = {InstitutionRole.INSTITUTION_ADMIN, InstitutionRole.TEACHER}
    if license_ is None or not (roles & staff or access.is_system_admin(user)):
        return None
    usage = seat_usage(institution)
    return {
        "starts_on": license_.starts_on,
        "ends_on": license_.ends_on,
        "max_students": license_.max_students,
        "max_teachers": license_.max_teachers,
        "students": usage[InstitutionRole.STUDENT],
        "teachers": usage[InstitutionRole.TEACHER],
        "includes_plus": license_.includes_plus,
    }


def institution_data(user: User, institution: Institution) -> dict[str, Any]:
    roles = access.institution_roles(user, institution)
    order = list(InstitutionRole.values)
    return {
        "id": institution.pk,
        "name": institution.name,
        "country": institution.country,
        "website": institution.website,
        "email_domains": list(institution.email_domains),
        "is_active": institution.is_active,
        "is_fictitious": institution.is_fictitious,
        "my_roles": sorted(roles, key=order.index),
        "licensed": active_license(institution) is not None,
        "license": license_data(user, institution, roles),
    }


def invitation_data(invitation: Invitation) -> dict[str, Any]:
    inviter = invitation.invited_by
    return {
        "id": invitation.pk,
        "institution": {
            "id": invitation.institution.pk,
            "name": invitation.institution.name,
            "is_fictitious": invitation.institution.is_fictitious,
        },
        "email": invitation.email,
        "role": invitation.role,
        "status": invitation.status(),
        "invited_by": (
            {"id": inviter.pk, "first_name": inviter.first_name, "last_name": inviter.last_name}
            if inviter
            else None
        ),
        "created_at": invitation.created_at,
        "expires_at": invitation.expires_at,
    }


class InstitutionListView(APIView):
    permission_classes = PRIVATE

    @extend_schema(
        tags=TAGS,
        summary="Instituciones del usuario",
        description="Las instituciones de las que es miembro, con sus roles en cada una.",
        responses={200: s.InstitutionSerializer(many=True), 401: ERROR},
    )
    def get(self, request: Request) -> Response:
        institutions = access.visible_institutions(request.user).order_by("name")
        return Response(
            s.InstitutionSerializer(
                [institution_data(request.user, row) for row in institutions], many=True
            ).data
        )


class InstitutionDetailView(APIView):
    permission_classes = PRIVATE

    @extend_schema(
        tags=TAGS,
        summary="Una institución",
        responses={200: s.InstitutionSerializer, 401: ERROR, 404: ERROR},
    )
    def get(self, request: Request, institution_id) -> Response:
        institution = _institution(request, institution_id)
        return Response(s.InstitutionSerializer(institution_data(request.user, institution)).data)


ROLE_FILTER = OpenApiParameter(
    "role", str, OpenApiParameter.QUERY, enum=list(InstitutionRole.values), required=False
)
PAGE = OpenApiParameter("page", int, OpenApiParameter.QUERY, required=False)
PAGE_SIZE = OpenApiParameter(
    "page_size", int, OpenApiParameter.QUERY, required=False, description="Hasta 100."
)
SEARCH = OpenApiParameter(
    "search", str, OpenApiParameter.QUERY, required=False, description="Nombre o correo."
)


class MemberListView(APIView):
    permission_classes = PRIVATE

    @extend_schema(
        tags=TAGS,
        summary="Miembros de la institución",
        description="Solo la administración institucional. Paginada.",
        parameters=[ROLE_FILTER, SEARCH, PAGE, PAGE_SIZE],
        responses={200: s.PaginatedMemberListSerializer, 401: ERROR, 403: ERROR, 404: ERROR},
    )
    def get(self, request: Request, institution_id) -> Response:
        institution = _admin_institution(request, institution_id)
        users = membership.members(institution)
        role = request.query_params.get("role")
        if role in InstitutionRole.values:
            users = users.filter(memberships__institution=institution, memberships__role=role)
        if search := request.query_params.get("search", "").strip():
            users = users.filter(
                Q(first_name__icontains=search)
                | Q(last_name__icontains=search)
                | Q(email__icontains=search)
            )
        paginator = StandardPagination()
        page = paginator.paginate_queryset(users, request, view=self)
        roles = membership.roles_by_user(institution, page)
        joined = dict(
            Membership.objects.filter(institution=institution, user__in=page)
            .values_list("user_id")
            .annotate(first=Min("created_at"))
            .values_list("user_id", "first")
        )
        rows = [
            {
                "user": {
                    "id": user.pk,
                    "first_name": user.first_name,
                    "last_name": user.last_name,
                    "email": user.email,
                },
                "roles": roles.get(user.pk, []),
                "joined_at": joined.get(user.pk),
            }
            for user in page
        ]
        return paginator.get_paginated_response(s.MemberSerializer(rows, many=True).data)


class MemberDetailView(APIView):
    permission_classes = PRIVATE

    @extend_schema(
        tags=TAGS,
        summary="Cambiar los roles de un miembro",
        description=(
            "Responde 409 last_admin si dejaría la institución sin administración. Quien pierde "
            "el rol de docente o de estudiante sale de los cursos con ese papel."
        ),
        request=s.MemberRolesSerializer,
        responses={200: s.MemberRolesSerializer, 400: ERROR, 403: ERROR, 404: ERROR, 409: ERROR},
    )
    def patch(self, request: Request, institution_id, user_id) -> Response:
        institution = _admin_institution(request, institution_id)
        user = get_object_or_404(User, pk=user_id)
        serializer = s.MemberRolesSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        with translate_errors():
            roles = membership.set_roles(
                request.user, institution, user, set(serializer.validated_data["roles"])
            )
        order = list(InstitutionRole.values)
        return Response({"roles": sorted(roles, key=order.index)})

    @extend_schema(
        tags=TAGS,
        summary="Dar de baja a un miembro",
        description="Sale de la institución y de todos sus cursos.",
        responses={204: None, 403: ERROR, 404: ERROR, 409: ERROR},
    )
    def delete(self, request: Request, institution_id, user_id) -> Response:
        institution = _admin_institution(request, institution_id)
        user = get_object_or_404(User, pk=user_id)
        with translate_errors():
            membership.remove_member(request.user, institution, user)
        return Response(status=status.HTTP_204_NO_CONTENT)


class InstitutionTeacherListView(APIView):
    permission_classes = PRIVATE

    @extend_schema(
        tags=TAGS,
        summary="Docentes de la institución",
        description="Para elegir docentes de un curso. La ven sus docentes y su administración.",
        responses={200: s.UserRefSerializer(many=True), 403: ERROR, 404: ERROR},
    )
    def get(self, request: Request, institution_id) -> Response:
        institution = _institution(request, institution_id)
        if not access.can_create_courses(request.user, institution):
            raise exceptions.PermissionDenied(code="permission_denied")
        teachers = User.objects.filter(
            memberships__institution=institution, memberships__role=InstitutionRole.TEACHER
        ).order_by("last_name", "first_name", "email")
        return Response(
            s.UserRefSerializer(
                [
                    {
                        "id": user.pk,
                        "first_name": user.first_name,
                        "last_name": user.last_name,
                        "email": user.email,
                    }
                    for user in teachers
                ],
                many=True,
            ).data
        )


class InvitationListView(APIView):
    permission_classes = PRIVATE
    throttle_scope = "invitations"

    def get_throttles(self):
        if self.request.method == "POST":
            return [ScopedRateThrottle()]
        return super().get_throttles()

    @extend_schema(
        tags=TAGS,
        summary="Invitaciones pendientes de la institución",
        responses={200: s.InvitationSerializer(many=True), 403: ERROR, 404: ERROR},
    )
    def get(self, request: Request, institution_id) -> Response:
        institution = _admin_institution(request, institution_id)
        invitations = Invitation.objects.select_related("institution", "invited_by").filter(
            institution=institution,
            accepted_at__isnull=True,
            declined_at__isnull=True,
            revoked_at__isnull=True,
            expires_at__gt=timezone.now(),
        )
        return Response(
            s.InvitationSerializer([invitation_data(row) for row in invitations], many=True).data
        )

    @extend_schema(
        tags=TAGS,
        summary="Invitar a la institución",
        description=(
            "Envía un correo con un enlace a la web. La invitación caduca a los 14 días y se "
            "acepta con la sesión de ese correo, verificado."
        ),
        request=s.InvitationCreateSerializer,
        responses={
            201: s.InvitationSerializer,
            400: ERROR,
            403: ERROR,
            404: ERROR,
            409: ERROR,
            429: ERROR,
        },
    )
    def post(self, request: Request, institution_id) -> Response:
        institution = _admin_institution(request, institution_id)
        serializer = s.InvitationCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        with translate_errors():
            invitation = membership.invite(
                request.user,
                institution,
                serializer.validated_data["email"],
                serializer.validated_data["role"],
                language=getattr(request, "LANGUAGE_CODE", None),
            )
        return Response(
            s.InvitationSerializer(invitation_data(invitation)).data,
            status=status.HTTP_201_CREATED,
        )


class InvitationRevokeView(APIView):
    permission_classes = PRIVATE

    @extend_schema(
        tags=TAGS,
        summary="Retirar una invitación",
        responses={204: None, 403: ERROR, 404: ERROR, 409: ERROR},
    )
    def delete(self, request: Request, institution_id, invitation_id) -> Response:
        institution = _admin_institution(request, institution_id)
        invitation = get_object_or_404(Invitation, pk=invitation_id, institution=institution)
        with translate_errors():
            membership.revoke_invitation(request.user, invitation)
        return Response(status=status.HTTP_204_NO_CONTENT)


class InstitutionCourseListView(APIView):
    permission_classes = PRIVATE

    @extend_schema(
        tags=TAGS,
        summary="Cursos de la institución",
        description=(
            "La administración ve todos; un docente, los que da. Crear un curso lo pueden hacer "
            "sus docentes y su administración: quien lo crea queda como docente."
        ),
        responses={200: s.CourseSummarySerializer(many=True), 403: ERROR, 404: ERROR},
    )
    def get(self, request: Request, institution_id) -> Response:
        institution = _institution(request, institution_id)
        courses = Course.objects.filter(institution=institution).select_related("institution")
        if not access.is_institution_admin(request.user, institution):
            if not access.can_create_courses(request.user, institution):
                raise exceptions.PermissionDenied(code="permission_denied")
            courses = courses.filter(
                enrollments__user=request.user, enrollments__role=CourseRole.TEACHER
            )
        return Response(course_summaries(request.user, list(courses.order_by("title"))))

    @extend_schema(
        tags=TAGS,
        summary="Crear un curso",
        request=s.CourseWriteSerializer,
        responses={201: s.CourseSummarySerializer, 400: ERROR, 403: ERROR, 404: ERROR, 409: ERROR},
    )
    def post(self, request: Request, institution_id) -> Response:
        institution = _institution(request, institution_id)
        serializer = s.CourseWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        with translate_errors():
            course = create_course(request.user, institution, serializer.validated_data)
        return Response(course_summaries(request.user, [course])[0], status=status.HTTP_201_CREATED)


class InstitutionStatisticsView(APIView):
    permission_classes = PRIVATE

    @extend_schema(
        tags=TAGS,
        summary="Estadísticas de la institución",
        description="Solo cifras agregadas (ADR 0047). Solo la administración institucional.",
        responses={200: s.InstitutionStatisticsSerializer, 403: ERROR, 404: ERROR},
    )
    def get(self, request: Request, institution_id) -> Response:
        institution = _admin_institution(request, institution_id)
        return Response(
            s.InstitutionStatisticsSerializer(grades.institution_statistics(institution)).data
        )


class InstitutionReportView(APIView):
    permission_classes = PRIVATE

    @extend_schema(
        tags=TAGS,
        summary="Informe de la institución en CSV",
        description=(
            "Cifras agregadas por curso, sin datos individuales (ADR 0047 y 0050). Solo la "
            "administración institucional; disponible también sin licencia vigente."
        ),
        responses={
            (200, "text/csv"): OpenApiResponse(response=OpenApiTypes.STR),
            403: ERROR,
            404: ERROR,
        },
    )
    def get(self, request: Request, institution_id) -> HttpResponse:
        institution = _admin_institution(request, institution_id)
        language = getattr(request, "LANGUAGE_CODE", "es") or "es"
        content = grades.institution_report_csv(institution, language)
        response = HttpResponse("\ufeff" + content, content_type="text/csv; charset=utf-8")
        filename = slugify(institution.name) or "institucion"
        response["Content-Disposition"] = f'attachment; filename="informe-{filename}.csv"'
        return response


# --- Invitaciones del usuario -----------------------------------------------------------------


class MyInvitationListView(APIView):
    permission_classes = (IsAuthenticated,)

    @extend_schema(
        tags=TAGS,
        operation_id="institutions_my_invitations_list",
        summary="Mis invitaciones pendientes",
        description=(
            "Invitaciones abiertas al correo del usuario. Exige el correo verificado (403 "
            "email_not_verified): es la prueba de que el correo es suyo."
        ),
        responses={200: s.InvitationSerializer(many=True), 401: ERROR, 403: ERROR},
    )
    def get(self, request: Request) -> Response:
        with translate_errors():
            invitations = membership.pending_invitations(request.user)
        return Response(
            s.InvitationSerializer([invitation_data(row) for row in invitations], many=True).data
        )


class InvitationAcceptView(APIView):
    permission_classes = (IsAuthenticated,)

    @extend_schema(
        tags=TAGS,
        summary="Aceptar una invitación",
        request=None,
        responses={200: s.InstitutionSerializer, 403: ERROR, 409: ERROR},
    )
    def post(self, request: Request, invitation_id) -> Response:
        with translate_errors():
            granted = membership.accept_invitation(request.user, invitation_id)
        return Response(
            s.InstitutionSerializer(institution_data(request.user, granted.institution)).data
        )


class InvitationDeclineView(APIView):
    permission_classes = (IsAuthenticated,)

    @extend_schema(
        tags=TAGS,
        summary="Rechazar una invitación",
        request=None,
        responses={204: None, 403: ERROR, 409: ERROR},
    )
    def post(self, request: Request, invitation_id) -> Response:
        with translate_errors():
            membership.decline_invitation(request.user, invitation_id)
        return Response(status=status.HTTP_204_NO_CONTENT)
