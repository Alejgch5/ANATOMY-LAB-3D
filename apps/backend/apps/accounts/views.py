"""Endpoints de autenticación (/api/v1/auth/) y de la cuenta actual (/api/v1/users/)."""

from typing import Any

from django.core.exceptions import ValidationError as DjangoValidationError
from django.utils.translation import gettext_lazy as _
from drf_spectacular.utils import OpenApiParameter, OpenApiResponse, extend_schema
from rest_framework import exceptions, status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from apps.core.exceptions import ErrorResponseSerializer

from .cookies import clear_refresh_cookie, read_refresh_cookie, set_refresh_cookie
from .models import User
from .permissions import CSRF_GUARD_HEADER, CSRF_GUARD_VALUE, RequiresCsrfGuardHeader
from .serializers import (
    AccountMessageSerializer,
    AccountTokenSerializer,
    AuthSessionSerializer,
    EmailVerificationResultSerializer,
    LoginSerializer,
    PasswordResetConfirmSerializer,
    PasswordResetRequestSerializer,
    RegisterSerializer,
    UserSerializer,
)
from .services import (
    EmailAlreadyRegisteredError,
    EmailAlreadyVerifiedError,
    authenticate_user,
    register_user,
    request_email_verification,
    request_password_reset,
    reset_password,
    verify_email,
)
from .tokens import issue_tokens, revoke_refresh_token, rotate_refresh_token
from .verification import InvalidAccountTokenError

CSRF_GUARD_PARAMETER = OpenApiParameter(
    name=CSRF_GUARD_HEADER,
    type=str,
    location=OpenApiParameter.HEADER,
    required=True,
    enum=[CSRF_GUARD_VALUE],
    description="Protección CSRF de los endpoints que usan la cookie del refresh token.",
)
ERROR = ErrorResponseSerializer


def register_from_request(request: Request) -> User:
    """Crea la cuenta con los datos de la petición (web y app nativa)."""
    serializer = RegisterSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)
    try:
        return register_user(**serializer.validated_data, language=request.LANGUAGE_CODE)
    except EmailAlreadyRegisteredError as exc:
        raise exceptions.ValidationError(
            {"email": [_("An account with this email address already exists.")]},
            code="email_taken",
        ) from exc


def authenticate_from_request(request: Request) -> User:
    """Comprueba el correo y la contraseña de la petición (web y app nativa)."""
    serializer = LoginSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)
    return authenticate_user(
        request._request,
        email=serializer.validated_data["email"],
        password=serializer.validated_data["password"],
    )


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
        description=(
            "Crea una cuenta con el rol STUDENT, inicia la sesión y envía el enlace para "
            "verificar el correo."
        ),
        tags=["auth"],
        auth=[],
        parameters=[CSRF_GUARD_PARAMETER],
        request=RegisterSerializer,
        responses={201: AuthSessionSerializer, 400: ERROR, 403: ERROR, 429: ERROR},
    )
    def post(self, request: Request) -> Response:
        user = register_from_request(request)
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
        user = authenticate_from_request(request)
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


INVALID_LINK = _("The link is invalid or has expired.")


class EmailAlreadyVerified(exceptions.APIException):
    status_code = status.HTTP_409_CONFLICT
    default_detail = _("Your email address is already verified.")
    default_code = "already_verified"


def invalid_link() -> exceptions.ValidationError:
    return exceptions.ValidationError({"token": [INVALID_LINK]}, code="invalid_token")


class AnonymousAccountView(APIView):
    """Endpoints de los enlaces del correo: no usan la sesión y comparten el límite «auth»."""

    authentication_classes = ()
    permission_classes = (AllowAny,)
    throttle_classes = (ScopedRateThrottle,)
    throttle_scope = "auth"


class EmailVerifyView(AnonymousAccountView):
    @extend_schema(
        operation_id="auth_email_verify",
        summary="Verificar el correo",
        description="Confirma el correo con el token del enlace. Es idempotente.",
        tags=["auth"],
        auth=[],
        request=AccountTokenSerializer,
        responses={200: EmailVerificationResultSerializer, 400: ERROR, 429: ERROR},
    )
    def post(self, request: Request) -> Response:
        serializer = AccountTokenSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            user = verify_email(serializer.validated_data["token"])
        except InvalidAccountTokenError as exc:
            raise invalid_link() from exc
        return Response({"email_verified": user.email_verified})


class EmailVerificationRequestView(APIView):
    permission_classes = (IsAuthenticated,)
    throttle_classes = (ScopedRateThrottle,)
    throttle_scope = "auth"

    @extend_schema(
        operation_id="auth_email_verification_create",
        summary="Reenviar el enlace de verificación",
        description=(
            "Envía de nuevo el enlace al correo de la cuenta autenticada. Como máximo uno por "
            "minuto: una petición antes de tiempo responde igual, pero no envía otro."
        ),
        tags=["auth"],
        request=None,
        responses={202: AccountMessageSerializer, 401: ERROR, 409: ERROR, 429: ERROR},
    )
    def post(self, request: Request) -> Response:
        try:
            request_email_verification(request.user, request.LANGUAGE_CODE)
        except EmailAlreadyVerifiedError as exc:
            raise EmailAlreadyVerified from exc
        return Response(
            {"detail": _("We have sent you a new confirmation link.")},
            status=status.HTTP_202_ACCEPTED,
        )


class PasswordResetRequestView(AnonymousAccountView):
    @extend_schema(
        operation_id="auth_password_reset_create",
        summary="Pedir el restablecimiento de la contraseña",
        description=(
            "Envía un enlace de un solo uso si existe una cuenta activa con ese correo. La "
            "respuesta es siempre la misma: no revela si la cuenta existe."
        ),
        tags=["auth"],
        auth=[],
        request=PasswordResetRequestSerializer,
        responses={202: AccountMessageSerializer, 400: ERROR, 429: ERROR},
    )
    def post(self, request: Request) -> Response:
        serializer = PasswordResetRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        request_password_reset(serializer.validated_data["email"], request.LANGUAGE_CODE)
        return Response(
            {
                "detail": _(
                    "If an account exists for this address, we have sent you a link to reset "
                    "your password."
                )
            },
            status=status.HTTP_202_ACCEPTED,
        )


class PasswordResetConfirmView(AnonymousAccountView):
    @extend_schema(
        operation_id="auth_password_reset_confirm",
        summary="Elegir una contraseña nueva",
        description=(
            "Cambia la contraseña con el token del enlace y cierra todas las sesiones de la "
            "cuenta. El enlace deja de valer al usarlo."
        ),
        tags=["auth"],
        auth=[],
        request=PasswordResetConfirmSerializer,
        responses={
            204: OpenApiResponse(description="Contraseña cambiada."),
            400: ERROR,
            429: ERROR,
        },
    )
    def post(self, request: Request) -> Response:
        serializer = PasswordResetConfirmSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            reset_password(
                serializer.validated_data["token"], serializer.validated_data["password"]
            )
        except InvalidAccountTokenError as exc:
            raise invalid_link() from exc
        except DjangoValidationError as exc:
            raise exceptions.ValidationError({"password": list(exc.messages)}) from exc
        return Response(status=status.HTTP_204_NO_CONTENT)
