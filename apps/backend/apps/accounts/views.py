"""Endpoints de autenticación (/api/v1/auth/) y de la cuenta actual (/api/v1/users/)."""

from typing import Any

from django.utils.translation import gettext_lazy as _
from drf_spectacular.utils import OpenApiParameter, OpenApiResponse, extend_schema
from rest_framework import exceptions, status
from rest_framework.permissions import IsAuthenticated
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from apps.core.exceptions import ErrorResponseSerializer

from .cookies import clear_refresh_cookie, read_refresh_cookie, set_refresh_cookie
from .permissions import CSRF_GUARD_HEADER, CSRF_GUARD_VALUE, RequiresCsrfGuardHeader
from .serializers import AuthSessionSerializer, LoginSerializer, RegisterSerializer, UserSerializer
from .services import EmailAlreadyRegisteredError, authenticate_user, register_user
from .tokens import issue_tokens, revoke_refresh_token, rotate_refresh_token

CSRF_GUARD_PARAMETER = OpenApiParameter(
    name=CSRF_GUARD_HEADER,
    type=str,
    location=OpenApiParameter.HEADER,
    required=True,
    enum=[CSRF_GUARD_VALUE],
    description="Protección CSRF de los endpoints que usan la cookie del refresh token.",
)
ERROR = ErrorResponseSerializer


class CookieAuthView(APIView):
    """Base de los endpoints de autenticación basados en la cookie del refresh token."""

    authentication_classes = ()
    permission_classes = (RequiresCsrfGuardHeader,)

    def get_authenticate_header(self, request: Request) -> str:
        # Sin esta cabecera DRF convertiría los 401 en 403.
        return 'Bearer realm="api"'


class RegisterView(CookieAuthView):
    throttle_classes = (ScopedRateThrottle,)
    throttle_scope = "auth"

    @extend_schema(
        operation_id="auth_register",
        summary="Crear una cuenta",
        description="Crea una cuenta con el rol STUDENT e inicia la sesión.",
        tags=["auth"],
        auth=[],
        parameters=[CSRF_GUARD_PARAMETER],
        request=RegisterSerializer,
        responses={201: AuthSessionSerializer, 400: ERROR, 403: ERROR, 429: ERROR},
    )
    def post(self, request: Request) -> Response:
        serializer = RegisterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            user = register_user(**serializer.validated_data)
        except EmailAlreadyRegisteredError as exc:
            raise exceptions.ValidationError(
                {"email": [_("An account with this email address already exists.")]},
                code="email_taken",
            ) from exc
        tokens = issue_tokens(user)
        response = Response(
            AuthSessionSerializer.build(tokens.access, user), status=status.HTTP_201_CREATED
        )
        set_refresh_cookie(response, tokens.refresh)
        return response


class LoginView(CookieAuthView):
    throttle_classes = (ScopedRateThrottle,)
    throttle_scope = "auth"

    @extend_schema(
        operation_id="auth_login",
        summary="Iniciar sesión",
        description="Devuelve un access token y establece el refresh token en una cookie httpOnly.",
        tags=["auth"],
        auth=[],
        parameters=[CSRF_GUARD_PARAMETER],
        request=LoginSerializer,
        responses={200: AuthSessionSerializer, 400: ERROR, 401: ERROR, 403: ERROR, 429: ERROR},
    )
    def post(self, request: Request) -> Response:
        serializer = LoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = authenticate_user(
            request._request,
            email=serializer.validated_data["email"],
            password=serializer.validated_data["password"],
        )
        tokens = issue_tokens(user)
        response = Response(AuthSessionSerializer.build(tokens.access, user))
        set_refresh_cookie(response, tokens.refresh)
        return response


class RefreshView(CookieAuthView):
    @extend_schema(
        operation_id="auth_refresh",
        summary="Renovar la sesión",
        description=(
            "Usa la cookie del refresh token, la invalida y emite un par nuevo (rotación). "
            "Si la cookie no es válida, responde 401 y la elimina."
        ),
        tags=["auth"],
        auth=[],
        parameters=[CSRF_GUARD_PARAMETER],
        request=None,
        responses={200: AuthSessionSerializer, 401: ERROR, 403: ERROR, 429: ERROR},
    )
    def post(self, request: Request) -> Response:
        raw_refresh = read_refresh_cookie(request)
        if not raw_refresh:
            raise exceptions.NotAuthenticated(_("There is no active session."))
        user, tokens = rotate_refresh_token(raw_refresh)
        response = Response(AuthSessionSerializer.build(tokens.access, user))
        set_refresh_cookie(response, tokens.refresh)
        return response

    def finalize_response(
        self, request: Request, response: Response, *args: Any, **kwargs: Any
    ) -> Response:
        response = super().finalize_response(request, response, *args, **kwargs)
        if response.status_code == status.HTTP_401_UNAUTHORIZED:
            clear_refresh_cookie(response)
        return response


class LogoutView(CookieAuthView):
    @extend_schema(
        operation_id="auth_logout",
        summary="Cerrar sesión",
        description="Invalida el refresh token de la cookie y la elimina. Es idempotente.",
        tags=["auth"],
        auth=[],
        parameters=[CSRF_GUARD_PARAMETER],
        request=None,
        responses={204: OpenApiResponse(description="Sesión cerrada."), 403: ERROR},
    )
    def post(self, request: Request) -> Response:
        raw_refresh = read_refresh_cookie(request)
        if raw_refresh:
            revoke_refresh_token(raw_refresh)
        response = Response(status=status.HTTP_204_NO_CONTENT)
        clear_refresh_cookie(response)
        return response


class MeView(APIView):
    permission_classes = (IsAuthenticated,)

    @extend_schema(
        operation_id="users_me_retrieve",
        summary="Usuario autenticado",
        tags=["users"],
        responses={200: UserSerializer, 401: ERROR},
    )
    def get(self, request: Request) -> Response:
        return Response(UserSerializer(request.user).data)
