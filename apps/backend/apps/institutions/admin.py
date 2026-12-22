"""Administración de las instituciones (solo SYSTEM_ADMIN; ADR 0045).

Aquí se crean las instituciones con su primera persona administradora. Los cursos se gestionan
desde la web; la administración solo los muestra. Los resultados de los estudiantes no se ven
aquí (ADR 0047).
"""

from django.contrib import admin
from django.utils.translation import gettext_lazy as _

from apps.core.admin import ADMIN_ROLES, AuditedAdminMixin, ReadOnlyAdminMixin, RoleBasedAdminMixin

from .models import Course, Institution, Invitation, Membership


class MembershipInline(admin.TabularInline):
    model = Membership
    fields = ("user", "role", "created_at", "created_by")
    readonly_fields = ("created_at", "created_by")
    autocomplete_fields = ("user",)
    extra = 0


@admin.register(Institution)
class InstitutionAdmin(AuditedAdminMixin, RoleBasedAdminMixin, admin.ModelAdmin):
    view_roles = ADMIN_ROLES
    edit_roles = ADMIN_ROLES
    list_display = ("name", "country", "is_active", "is_fictitious", "created_at")
    list_filter = ("is_active", "is_fictitious", "country")
    search_fields = ("name", "email_domains")
    fields = ("name", "country", "website", "email_domains", "is_active", "is_fictitious")
    inlines = (MembershipInline,)


@admin.register(Invitation)
class InvitationAdmin(ReadOnlyAdminMixin, admin.ModelAdmin):
    view_roles = ADMIN_ROLES
    list_display = ("email", "institution", "role", "created_at", "expires_at", "status_label")
    list_filter = ("role", "institution")
    search_fields = ("email", "institution__name")

    @admin.display(description=_("status"))
    def status_label(self, invitation: Invitation) -> str:
        return invitation.status()


@admin.register(Course)
class CourseAdmin(ReadOnlyAdminMixin, admin.ModelAdmin):
    view_roles = ADMIN_ROLES
    list_display = ("title", "institution", "code", "term", "status", "created_at")
    list_filter = ("status", "institution")
    search_fields = ("title", "code", "institution__name")
    exclude = ("join_code",)
