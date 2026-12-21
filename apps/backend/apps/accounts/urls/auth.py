from django.urls import path

from apps.accounts.native_views import (
    NativeLoginView,
    NativeLogoutView,
    NativeRefreshView,
    NativeRegisterView,
)
from apps.accounts.views import (
    EmailVerificationRequestView,
    EmailVerifyView,
    LoginView,
    LogoutView,
    PasswordResetConfirmView,
    PasswordResetRequestView,
    RefreshView,
    RegisterView,
)

urlpatterns = [
    path("register/", RegisterView.as_view(), name="auth-register"),
    path("login/", LoginView.as_view(), name="auth-login"),
    path("refresh/", RefreshView.as_view(), name="auth-refresh"),
    path("logout/", LogoutView.as_view(), name="auth-logout"),
    # App nativa: refresh token en el cuerpo, sin cookie (ADR 0042).
    path("native/register/", NativeRegisterView.as_view(), name="auth-native-register"),
    path("native/login/", NativeLoginView.as_view(), name="auth-native-login"),
    path("native/refresh/", NativeRefreshView.as_view(), name="auth-native-refresh"),
    path("native/logout/", NativeLogoutView.as_view(), name="auth-native-logout"),
    path("email/verify/", EmailVerifyView.as_view(), name="auth-email-verify"),
    path(
        "email/verification/",
        EmailVerificationRequestView.as_view(),
        name="auth-email-verification",
    ),
    path("password/reset/", PasswordResetRequestView.as_view(), name="auth-password-reset"),
    path(
        "password/reset/confirm/",
        PasswordResetConfirmView.as_view(),
        name="auth-password-reset-confirm",
    ),
]
