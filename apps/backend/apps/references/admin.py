from django.contrib import admin
from django.utils.translation import gettext_lazy as _

from apps.core.admin import URL_FIELD_OVERRIDES, AuditedAdminMixin, RoleBasedAdminMixin

from .models import BibliographicSource


@admin.register(BibliographicSource)
class BibliographicSourceAdmin(AuditedAdminMixin, RoleBasedAdminMixin, admin.ModelAdmin):
    list_display = ("title", "authors", "year", "source_type", "verifiable", "is_fictitious")
    list_filter = ("source_type", "is_fictitious")
    search_fields = ("title", "authors", "doi", "pmid", "isbn")
    readonly_fields = ("created_by", "created_at", "updated_at")
    formfield_overrides = URL_FIELD_OVERRIDES
    fieldsets = (
        (None, {"fields": ("source_type", "title", "authors", "edition", "year", "language")}),
        (_("Publication"), {"fields": ("publisher", "journal", "volume", "issue", "pages")}),
        (
            _("Identifiers (at least one makes it verifiable)"),
            {"fields": ("doi", "pmid", "isbn", "url", "accessed_at")},
        ),
        (None, {"fields": ("notes", "is_fictitious", "created_by", "created_at", "updated_at")}),
    )

    @admin.display(description=_("verifiable"), boolean=True)
    def verifiable(self, obj: BibliographicSource) -> bool:
        return obj.is_verifiable
