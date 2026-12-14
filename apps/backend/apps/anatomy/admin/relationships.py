from django.contrib import admin
from django.utils.translation import gettext_lazy as _

from apps.review.admin_mixins import AcademicStatusFilter

from ..models import AnatomicalCitation, StructureRelationship
from .editorial import (
    EDITORIAL_FIELDS,
    EDITORIAL_FIELDSET,
    EditorialAdminMixin,
    EditorialInlineMixin,
)


class RelationshipCitationInline(EditorialInlineMixin, admin.TabularInline):
    model = AnatomicalCitation
    fk_name = "relationship"
    fields = ("source", "scope", "locator", "note")
    autocomplete_fields = ("source",)


@admin.register(StructureRelationship)
class StructureRelationshipAdmin(EditorialAdminMixin, admin.ModelAdmin):
    list_display = (
        "source",
        "relationship_type",
        "target",
        "modality",
        "editorial_status",
        "is_live",
        "version",
    )
    list_filter = (
        "editorial_status",
        "relationship_type__category",
        "relationship_type",
        "modality",
        "is_live",
        "is_fictitious",
        AcademicStatusFilter,
    )
    list_select_related = ("source", "target", "relationship_type")
    search_fields = ("source__code", "target__code", "source__names__text", "target__names__text")
    autocomplete_fields = (
        "source",
        "target",
        "source_landmark",
        "target_landmark",
        "context_region",
    )
    readonly_fields = EDITORIAL_FIELDS
    inlines = (RelationshipCitationInline,)
    fieldsets = (
        (None, {"fields": ("source", "relationship_type", "target", "modality", "is_fictitious")}),
        (
            _("Precision and context"),
            {
                "fields": (
                    "source_landmark",
                    "target_landmark",
                    "context_region",
                    "context_note_es",
                    "context_note_en",
                )
            },
        ),
        (_("Description"), {"fields": ("description_es", "description_en")}),
        EDITORIAL_FIELDSET,
    )
