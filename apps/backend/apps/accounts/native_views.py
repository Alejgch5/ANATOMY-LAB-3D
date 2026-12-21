"""Sesión de la app nativa (/api/v1/auth/native/, ADR 0042).

Las mismas cuentas, credenciales y tokens que la web, con dos diferencias:

- el refresh token viaja en el cuerpo (la app lo guarda en el llavero del dispositivo) y
  nunca en una cookie;
- no se exige la cabecera contra CSRF: sin credenciales que se envíen solas (cookies), no hay
  CSRF posible.

La rotación, la lista negra y la detección de reutilización son las de la web (tokens.py).
"""

from drf_spectacular.utils import OpenApiResponse, extend_schema
from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from apps.core.exceptions import ErrorResponseSerializer

from .serializers import (
    LoginSerializer,
    NativeRefreshSerializer,
    NativeSessionSerializer,
    RegisterSerializer,
)
from .tokens import issue_tokens, revoke_refresh_token, rotate_refresh_token
from .views import authenticate_from_request, register_from_request

ERROR = ErrorResponseSerializer
TAGS = ["auth"]


class NativeAuthView(APIView):
    """Base de los endpoints de sesión de la app nativa."""

    authentication_classes = ()
    permission_classes = (AllowAny,)

    def get_authenticate_header(self, request: Request) -> str:
        # Sin esta cabecera DRF convertiría los 401 en 403.
        return 'Bearer realm="api"'


class NativeRegisterView(NativeAuthView):
    throttle_classes = (ScopedRateThrottle,)
    throttle_scope = "auth"

    @extend_schema(
        operation_id="auth_native_register",
        summary="Crear una cuenta desde la app nativa",
        description=(
            "Como auth_register, pero devuelve también el refresh token en el cuerpo y no "
            "establece ninguna cookie (ADR 0042)."
        ),
        tags=TAGS,
        auth=[],
        request=RegisterSerializer,
        responses={201: NativeSessionSerializer, 400: ERROR, 429: ERROR},
    )
    def post(self, request: Request) -> Response:
        user = register_from_request(request)
        tokens = issue_tokens(user)
        return Response(
            NativeSessionSerializer.build(tokens.access, tokens.refresh, user),
            status=status.HTTP_201_CREATED,
        )


class NativeLoginView(NativeAuthView):
    throttle_classes = (ScopedRateThrottle,)
    throttle_scope = "auth"

    @extend_schema(
        operation_id="auth_native_login",
        summary="Iniciar sesión desde la app nativa",
        description="Devuelve el access token y el refresh token en el cuerpo (ADR 0042).",
        tags=TAGS,
        auth=[],
        request=LoginSerializer,
        responses={200: NativeSessionSerializer, 400: ERROR, 401: ERROR, 429: ERROR},
    )
    def post(self, request: Request) -> Response:
        user = authenticate_from_request(request)
        tokens = issue_tokens(user)
        return Response(NativeSessionSerializer.build(tokens.access, tokens.refresh, user))


class NativeRefreshView(NativeAuthView):
    @extend_schema(
        operation_id="auth_native_refresh",
        summary="Renovar la sesión de la app nativa",
        description=(
            "Invalida el refresh token recibido y emite un par nuevo (rotación). Presentar un "
            "refresh token ya rotado cierra todas las sesiones del usuario (ADR 0017)."
        ),
        tags=TAGS,
        auth=[],
        request=NativeRefreshSerializer,
        responses={200: NativeSessionSerializer, 400: ERROR, 401: ERROR, 429: ERROR},
    )
    def post(self, request: Request) -> Response:
        serializer = NativeRefreshSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user, tokens = rotate_refresh_token(serializer.validated_data["refresh"])
        return Response(NativeSessionSerializer.build(tokens.access, tokens.refresh, user))


class NativeLogoutView(NativeAuthView):
    @extend_schema(
        operation_id="auth_native_logout",
        summary="Cerrar la sesión de la app nativa",
        description="Invalida el refresh token recibido. Es idempotente.",
        tags=TAGS,
        auth=[],
        request=NativeRefreshSerializer,
        responses={204: OpenApiResponse(description="Sesión cerrada."), 400: ERROR},
    )
    def post(self, request: Request) -> Response:
        serializer = NativeRefreshSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        revoke_refresh_token(serializer.validated_data["refresh"])
        return Response(status=status.HTTP_204_NO_CONTENT)
