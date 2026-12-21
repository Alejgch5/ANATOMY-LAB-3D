from django.conf import settings
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from .models import User
from .roles import RoleCode


class UserSerializer(serializers.ModelSerializer):
    roles = serializers.SerializerMethodField(help_text="Roles de plataforma asignados.")
    email_verified = serializers.BooleanField(
        read_only=True, help_text="El usuario confirmó su correo con el enlace enviado."
    )
    email_verification_required = serializers.SerializerMethodField(
        help_text=(
            "Guardar el progreso y reportar errores exigen el correo confirmado (registro abierto "
            "a usuarios reales)."
        )
    )

    class Meta:
        model = User
        fields = (
            "id",
            "email",
            "email_verified",
            "email_verification_required",
            "first_name",
            "last_name",
            "roles",
            "date_joined",
        )
        read_only_fields = fields

    @extend_schema_field(
        serializers.ListField(child=serializers.ChoiceField(choices=RoleCode.choices))
    )
    def get_roles(self, obj: User) -> list[str]:
        return sorted(obj.role_codes)

    def get_email_verification_required(self, obj: User) -> bool:
        return settings.ACCOUNTS_REQUIRE_VERIFIED_EMAIL


class RegisterSerializer(serializers.Serializer):
    email = serializers.EmailField(max_length=254)
    password = serializers.CharField(
        write_only=True, trim_whitespace=False, max_length=128, style={"input_type": "password"}
    )
    first_name = serializers.CharField(max_length=150)
    last_name = serializers.CharField(max_length=150)

    def validate_email(self, value: str) -> str:
        return User.objects.normalize_email(value)

    def validate(self, attrs: dict) -> dict:
        # Se valida contra un usuario provisional para detectar contraseñas
        # parecidas al correo o al nombre.
        candidate = User(
            email=attrs["email"], first_name=attrs["first_name"], last_name=attrs["last_name"]
        )
        try:
            validate_password(attrs["password"], user=candidate)
        except DjangoValidationError as exc:
            raise serializers.ValidationError({"password": list(exc.messages)}) from exc
        return attrs


class LoginSerializer(serializers.Serializer):
    email = serializers.EmailField(max_length=254)
    password = serializers.CharField(
        write_only=True, trim_whitespace=False, max_length=128, style={"input_type": "password"}
    )


class AuthSessionSerializer(serializers.Serializer):
    """Sesión iniciada: access token y datos del usuario.

    El refresh token NO se incluye en el cuerpo: viaja en una cookie httpOnly.
    """

    access = serializers.CharField(
        help_text="Access token JWT. Enviar como 'Authorization: Bearer <token>'."
    )
    access_expires_in = serializers.IntegerField(help_text="Segundos de validez del access token.")
    user = UserSerializer()

    @staticmethod
    def build(access: str, user: User) -> dict:
        lifetime = settings.SIMPLE_JWT["ACCESS_TOKEN_LIFETIME"]
        return AuthSessionSerializer(
            {"access": access, "access_expires_in": int(lifetime.total_seconds()), "user": user}
        ).data


class NativeSessionSerializer(serializers.Serializer):
    """Sesión de la app nativa: como la de la web, pero con el refresh token en el cuerpo.

    La app lo guarda en el almacenamiento seguro del dispositivo (Keychain o Keystore) y lo
    envía al renovar o cerrar la sesión (ADR 0042). Nunca se establece una cookie.
    """

    access = serializers.CharField(
        help_text="Access token JWT. Enviar como 'Authorization: Bearer <token>'."
    )
    access_expires_in = serializers.IntegerField(help_text="Segundos de validez del access token.")
    refresh = serializers.CharField(
        help_text=(
            "Refresh token JWT. Guardarlo solo en el almacenamiento seguro del dispositivo; "
            "se rota en cada renovación."
        )
    )
    refresh_expires_in = serializers.IntegerField(
        help_text="Segundos de validez del refresh token."
    )
    user = UserSerializer()

    @staticmethod
    def build(access: str, refresh: str, user: User) -> dict:
        jwt = settings.SIMPLE_JWT
        return NativeSessionSerializer(
            {
                "access": access,
                "access_expires_in": int(jwt["ACCESS_TOKEN_LIFETIME"].total_seconds()),
                "refresh": refresh,
                "refresh_expires_in": int(jwt["REFRESH_TOKEN_LIFETIME"].total_seconds()),
                "user": user,
            }
        ).data


class NativeRefreshSerializer(serializers.Serializer):
    refresh = serializers.CharField(
        max_length=2048, trim_whitespace=True, help_text="Refresh token vigente de la app."
    )


class AccountTokenSerializer(serializers.Serializer):
    token = serializers.CharField(
        max_length=512, trim_whitespace=True, help_text="Token del enlace recibido por correo."
    )


class PasswordResetRequestSerializer(serializers.Serializer):
    email = serializers.EmailField(max_length=254)


class PasswordResetConfirmSerializer(AccountTokenSerializer):
    password = serializers.CharField(
        write_only=True, trim_whitespace=False, max_length=128, style={"input_type": "password"}
    )


class EmailVerificationResultSerializer(serializers.Serializer):
    email_verified = serializers.BooleanField()


class AccountMessageSerializer(serializers.Serializer):
    detail = serializers.CharField(help_text="Mensaje para mostrar al usuario.")
