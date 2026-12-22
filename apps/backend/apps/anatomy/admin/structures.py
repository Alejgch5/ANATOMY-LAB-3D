from typing import Any

from django.contrib import admin
from django.http import HttpRequest
from django.utils.translation import gettext_lazy as _

from apps.review.admin_mixins import AcademicStatusFilter

from ..models import (
    AnatomicalCitation,
    AnatomicalLandmark,
    AnatomicalStructure,
    AnatomicalVariant,
    BoneDetail,
    JointDetail,
    LigamentDetail,
    MuscleDetail,
    NerveDetail,
    OrganDetail,
    StructureExternalId,
    StructureHierarchy,
    StructureName,
    StructureRegion,
    StructureSystem,
    VesselDetail,
)
from ..rules import DETAIL_KIND_BY_TYPE
from .editorial import (
    EDITORIAL_FIELDS,
    EDITORIAL_FIELDSET,
    EditorialAdminMixin,
    EditorialInlineMixin,
)


class NameInline(EditorialInlineMixin, admin.TabularInline):
    model = StructureName
    fields = ("language", "name_type", "text", "source", "source_locator")
    autocomplete_fields = ("source",)


class SystemInline(EditorialInlineMixin, admin.TabularInline):
    model = StructureSystem
    fields = ("system", "is_primary")


class RegionInline(EditorialInlineMixin, admin.TabularInline):
    model = StructureRegion
    fields = ("region", "is_primary")


class ParentInline(EditorialInlineMixin, admin.TabularInline):
    model = StructureHierarchy
    fk_name = "child"
    fields = ("parent", "hierarchy_type", "display_order")
    autocomplete_fields = ("parent",)
    verbose_name = _("parent structure")
    verbose_name_plural = _("hierarchy: parent structures")


class ExternalIdInline(EditorialInlineMixin, admin.TabularInline):
    model = StructureExternalId
    fields = ("system", "value", "notes")


class DetailInline(EditorialInlineMixin, admin.StackedInline):
    max_num = 1
    can_delete = True


class MuscleDetailInline(DetailInline):
    model = MuscleDetail
    fields = ("action_es", "action_en")


class NerveDetailInline(DetailInline):
    model = NerveDetail
    fields = (("roots", "fiber_type"), "trajectory_es", "trajectory_en")


class BoneDetailInline(DetailInline):
    model = BoneDetail
    fields = ("bone_shape",)


class JointDetailInline(DetailInline):
    model = JointDetail
    fields = (
        ("joint_class", "synovial_subtype"),
        "articular_surfaces",
        "capsule_es",
        "capsule_en",
        "axes_es",
        "axes_en",
        "movements_es",
        "movements_en",
        "stability_es",
        "stability_en",
    )
    autocomplete_fields = ("articular_surfaces",)


class VesselDetailInline(DetailInline):
    model = VesselDetail
    fields = ("trajectory_es", "trajectory_en")


class OrganDetailInline(DetailInline):
    model = OrganDetail
    fields = ("location_es", "location_en")


class LigamentDetailInline(DetailInline):
    model = LigamentDetail
    fields = ("ligament_type",)


DETAIL_INLINES = {
    "muscle": MuscleDetailInline,
    "nerve": NerveDetailInline,
    "bone": BoneDetailInline,
    "joint": JointDetailInline,
    "vessel": VesselDetailInline,
    "organ": OrganDetailInline,
    "ligament": LigamentDetailInline,
}


class LandmarkInline(EditorialInlineMixin, admin.StackedInline):
    model = AnatomicalLandmark
    fields = (
        ("landmark_type", "is_palpable", "display_order"),
        ("name_es", "name_en", "name_la"),
        "description_es",
        "description_en",
    )


class VariantInline(EditorialInlineMixin, admin.StackedInline):
    model = AnatomicalVariant
    fields = (
        ("title_es", "title_en"),
        "description_es",
        "description_en",
        ("prevalence_percent", "display_order"),
        "clinical_significance_es",
        "clinical_significance_en",
    )


class StructureCitationInline(EditorialInlineMixin, admin.TabularInline):
    model = AnatomicalCitation
    fk_name = "structure"
    fields = ("source", "scope", "locator", "landmark", "variant", "note")
    autocomplete_fields = ("source",)

    def get_formset(self, request: HttpRequest, obj: Any = None, **kwargs: Any):
        self._parent = obj
        return super().get_formset(request, obj, **kwargs)

    def formfield_for_foreignkey(self, db_field, request: HttpRequest, **kwargs: Any):
        # Una cita solo puede concretar accidentes o variantes de esta estructura.
        parent = getattr(self, "_parent", None)
        if db_field.name == "landmark":
            kwargs["queryset"] = AnatomicalLandmark.objects.filter(structure=parent)
        elif db_field.name == "variant":
            kwargs["queryset"] = AnatomicalVariant.objects.filter(structure=parent)
        return super().formfield_for_foreignkey(db_field, request, **kwargs)


@admin.register(AnatomicalStructure)
class AnatomicalStructureAdmin(EditorialAdminMixin, admin.ModelAdmin):
    list_display = (
        "code",
        "name_es",
        "structure_type",
        "editorial_status",
        "is_live",
        "version",
        "is_fictitious",
        "updated_at",
    )
    list_filter = (
        "editorial_status",
        "structure_type",
        "layer",
        "is_live",
        "is_fictitious",
        "systems",
        "regions",
        AcademicStatusFilter,
    )
    search_fields = ("code", "names__text")
    ordering = ("code",)
    readonly_fields = ("code", *EDITORIAL_FIELDS)
    fieldsets = (
        (None, {"fields": ("code", "structure_type", "layer", "precision_level", "is_fictitious")}),
        (
            _("Card texts"),
            {
                "fields": (
                    "description_es",
                    "description_en",
                    "function_es",
                    "function_en",
                    "clinical_notes_es",
                    "clinical_notes_en",
                )
            },
        ),
        EDITORIAL_FIELDSET,
    )

    def get_queryset(self, request: HttpRequest):
        return super().get_queryset(request).with_preferred_names()

    @admin.display(description=_("preferred name (Spanish)"), ordering="preferred_name_es")
    def name_es(self, obj: AnatomicalStructure) -> str:
        return obj.preferred_name_es or "—"

    def get_inlines(self, request: HttpRequest, obj: AnatomicalStructure | None) -> list:
        inlines: list = [NameInline, SystemInline, RegionInline, ParentInline, ExternalIdInline]
        if obj is not None:
            kind = DETAIL_KIND_BY_TYPE.get(obj.structure_type)
            if kind:
                inlines.append(DETAIL_INLINES[kind])
            inlines += [LandmarkInline, VariantInline, StructureCitationInline]
        return inlines
