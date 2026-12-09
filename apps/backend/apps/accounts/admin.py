from typing import Any

from django.contrib import admin
from django.contrib.auth.admin import UserAdmin as DjangoUserAdmin
from django.http import HttpRequest
from django.utils.translation import gettext_lazy as _

from apps.core import audit
from apps.core.admin import ADMIN_ROLES, RoleBasedAdminMixin
from apps.core.models import AuditAction

from .forms import UserChangeForm, UserCreationForm
from .models import Role, User, UserRole

# Campos que solo un superusuario puede cambiar (evitan escaladas de privilegios).
SUPERUSER_ONLY_FIELDS = ("is_superuser", "is_staff", "groups", "user_permissions")


@admin.register(Role)
class RoleAdmin(RoleBasedAdminMixin, admin.ModelAdmin):
    view_roles = edit_roles = ADMIN_ROLES
    list_display = ("code", "description")
    readonly_fields = ("code",)

    def has_add_permission(self, request: HttpRequest, *args: Any) -> bool:  # Definidos en código.
        return False

    def has_delete_permission(self, request: HttpRequest, obj: Any = None) -> bool:
        return False


class UserRoleInline(RoleBasedAdminMixin, admin.TabularInline):
    view_roles = edit_roles = ADMIN_ROLES
    model = UserRole
    fk_name = "user"
    extra = 0
    fields = ("role", "granted_at", "granted_by")
    readonly_fields = ("granted_at", "granted_by")


@admin.register(User)
class UserAdmin(RoleBasedAdminMixin, DjangoUserAdmin):
    view_roles = edit_roles = ADMIN_ROLES
    form = UserChangeForm
    add_form = UserCreationForm
    inlines = (UserRoleInline,)
    ordering = ("email",)
    list_display = (
        "email",
        "first_name",
        "last_name",
        "is_active",
        "email_verified_at",
        "date_joined",
    )
    list_filter = (
        "is_active",
        ("email_verified_at", admin.EmptyFieldListFilter),
        "is_superuser",
        "role_assignments__role",
    )
    search_fields = ("email", "first_name", "last_name")
    readonly_fields = ("last_login", "date_joined")
    fieldsets = (
        (None, {"fields": ("email", "email_verified_at", "password")}),
        (_("Personal info"), {"fields": ("first_name", "last_name")}),
        (
            _("Permissions"),
            {"fields": ("is_active", "is_staff", "is_superuser", "groups", "user_permissions")},
        ),
        (_("Important dates"), {"fields": ("last_login", "date_joined")}),
    )
    add_fieldsets = (
        (
            None,
            {
                "classes": ("wide",),
                "fields": (
                    "email",
                    "first_name",
                    "last_name",
                    "usable_password",
                    "password1",
                    "password2",
                ),
            },
        ),
    )

    def get_readonly_fields(self, request: HttpRequest, obj: Any = None) -> tuple[str, ...]:
        fields = tuple(super().get_readonly_fields(request, obj))
        if not request.user.is_superuser:
            fields += SUPERUSER_ONLY_FIELDS
        return fields

    def has_change_permission(self, request: HttpRequest, obj: Any = None) -> bool:
        # Un administrador que no es superusuario no puede modificar a un superusuario.
        if obj is not None and obj.is_superuser and not request.user.is_superuser:
            return False
        return super().has_change_permission(request, obj)

    def has_delete_permission(self, request: HttpRequest, obj: Any = None) -> bool:
        if obj is not None and obj.is_superuser and not request.user.is_superuser:
            return False
        return super().has_delete_permission(request, obj)

    def save_formset(self, request: HttpRequest, form, formset, change: bool) -> None:
        if formset.model is not UserRole:
            return super().save_formset(request, form, formset, change)
        revoked = [inline.instance for inline in formset.deleted_forms if inline.instance.pk]
        instances = formset.save(commit=False)
        for assignment in formset.deleted_objects:
            assignment.delete()
        for assignment in instances:
            is_new = assignment._state.adding
            if is_new:
                assignment.granted_by = request.user
            assignment.save()
            if is_new:
                audit.record(
                    request.user,
                    AuditAction.ROLE_GRANTED,
                    form.instance,
                    changes={"role": assignment.role_id},
                )
        for assignment in revoked:
            audit.record(
                request.user,
                AuditAction.ROLE_REVOKED,
                form.instance,
                changes={"role": assignment.role_id},
            )
        form.instance.refresh_role_cache()
        return None
