from django.contrib import admin
from django.http import HttpRequest

from apps.core.admin import AuditedAdminMixin, ReadOnlyAdminMixin, RoleBasedAdminMixin

from ..models import AnatomicalDiscipline, AnatomicalRegion, AnatomicalSystem, RelationshipType


class CatalogAdmin(AuditedAdminMixin, RoleBasedAdminMixin, admin.ModelAdmin):
    list_display = ("code", "name_es", "name_en", "display_order", "is_active")
    list_filter = ("is_active",)
    search_fields = ("code", "name_es", "name_en", "name_la")
    ordering = ("display_order", "name_es")

    def get_readonly_fields(self, request: HttpRequest, obj=None) -> tuple[str, ...]:
        # El código es la clave estable: no se cambia una vez creado.
        return ("code",) if obj else ()

    def has_delete_permission(self, request: HttpRequest, obj=None) -> bool:
        return False  # Se desactiva (is_active) en lugar de borrarse.


@admin.register(AnatomicalSystem)
class AnatomicalSystemAdmin(CatalogAdmin):
    pass


@admin.register(AnatomicalRegion)
class AnatomicalRegionAdmin(CatalogAdmin):
    list_display = ("code", "name_es", "name_en", "parent", "display_order", "is_active")
    list_filter = ("is_active", "parent")
    autocomplete_fields = ("parent",)


@admin.register(AnatomicalDiscipline)
class AnatomicalDisciplineAdmin(CatalogAdmin):
    pass


@admin.register(RelationshipType)
class RelationshipTypeAdmin(ReadOnlyAdminMixin, admin.ModelAdmin):
    """Catálogo ligado al código (simetría, calificadores): se cambia con migraciones."""

    list_display = (
        "code",
        "inverse_code",
        "category",
        "is_symmetric",
        "label_es",
        "inverse_label_es",
    )
    list_filter = ("category", "is_symmetric")
    search_fields = ("code", "inverse_code", "label_es", "label_en")
