"""Herramienta editorial de las actividades didácticas (misma lógica que el contenido
anatómico: solo se editan los borradores y las transiciones aplican el flujo editorial)."""

from django.contrib import admin
from django.utils.translation import gettext_lazy as _

from apps.anatomy.admin.editorial import (
    EDITORIAL_FIELDS,
    EDITORIAL_FIELDSET,
    EditorialAdminMixin,
    EditorialInlineMixin,
)
from apps.review.admin_mixins import AcademicStatusFilter

from .models import (
    ClinicalCase,
    ClinicalQuestion,
    DissectionGuide,
    DissectionStep,
    GuidedTour,
    LearningCitation,
    LearningItemStructure,
    Lesson,
    LessonSection,
    TourStop,
)

COMMON_FIELDS = (
    "title_es",
    "title_en",
    "slug",
    "summary_es",
    "summary_en",
    "level",
    "estimated_minutes",
    "access",
    "region",
    "asset",
    "is_fictitious",
)


class KeyStructureInline(EditorialInlineMixin, admin.TabularInline):
    model = LearningItemStructure
    fk_name = "item"
    fields = ("structure", "order")
    autocomplete_fields = ("structure",)


class CitationInline(EditorialInlineMixin, admin.TabularInline):
    model = LearningCitation
    fields = ("source", "locator", "order")
    autocomplete_fields = ("source",)


class LessonSectionInline(EditorialInlineMixin, admin.StackedInline):
    model = LessonSection
    fields = ("order", "heading_es", "heading_en", "body_es", "body_en", "image", "scene")
    autocomplete_fields = ("image",)


class TourStopInline(EditorialInlineMixin, admin.StackedInline):
    model = TourStop
    fields = ("order", "structure", "title_es", "title_en", "body_es", "body_en", "scene")
    autocomplete_fields = ("structure",)


class DissectionStepInline(EditorialInlineMixin, admin.StackedInline):
    model = DissectionStep
    fields = (
        "order",
        "title_es",
        "title_en",
        "instructions_es",
        "instructions_en",
        "remove",
        "identify",
        "scene",
    )
    autocomplete_fields = ("remove", "identify")


class ClinicalQuestionInline(EditorialInlineMixin, admin.StackedInline):
    model = ClinicalQuestion
    fields = (
        "order",
        "prompt_es",
        "prompt_en",
        ("option_a_es", "option_a_en"),
        ("option_b_es", "option_b_en"),
        ("option_c_es", "option_c_en"),
        ("option_d_es", "option_d_en"),
        ("option_e_es", "option_e_en"),
        "correct_option",
        "explanation_es",
        "explanation_en",
        "structure",
    )
    autocomplete_fields = ("structure",)


class LearningItemAdmin(EditorialAdminMixin, admin.ModelAdmin):
    list_display = (
        "title_es",
        "slug",
        "level",
        "access",
        "region",
        "editorial_status",
        "is_live",
        "version",
        "is_fictitious",
        "updated_at",
    )
    list_filter = (
        "editorial_status",
        "level",
        "access",
        "is_live",
        "is_fictitious",
        "region",
        AcademicStatusFilter,
    )
    search_fields = ("title_es", "title_en", "slug")
    ordering = ("title_es",)
    autocomplete_fields = ("region", "asset")
    readonly_fields = EDITORIAL_FIELDS
    extra_fields: tuple[str, ...] = ()
    step_inline: type | None = None

    def get_fieldsets(self, request, obj=None):
        return (
            (None, {"fields": COMMON_FIELDS + self.extra_fields}),
            EDITORIAL_FIELDSET,
        )

    def get_inlines(self, request, obj):
        return [KeyStructureInline, self.step_inline, CitationInline]


@admin.register(Lesson)
class LessonAdmin(LearningItemAdmin):
    extra_fields = ("objectives_es", "objectives_en")
    step_inline = LessonSectionInline


@admin.register(GuidedTour)
class GuidedTourAdmin(LearningItemAdmin):
    step_inline = TourStopInline


@admin.register(DissectionGuide)
class DissectionGuideAdmin(LearningItemAdmin):
    step_inline = DissectionStepInline

    def get_fieldsets(self, request, obj=None):
        notice = (
            _("Dissection order"),
            {
                "description": _(
                    "The order of the steps is anatomical content: the academic reviewer "
                    "validates it before publication (ADR 0025)."
                ),
                "fields": (),
            },
        )
        return (*super().get_fieldsets(request, obj)[:1], notice, EDITORIAL_FIELDSET)


@admin.register(ClinicalCase)
class ClinicalCaseAdmin(LearningItemAdmin):
    extra_fields = ("presentation_es", "presentation_en")
    step_inline = ClinicalQuestionInline

    def get_fieldsets(self, request, obj=None):
        notice = (
            _("Clinical content"),
            {
                "description": _(
                    "The case, its answers and its explanations are clinical content written by "
                    "people: the academic reviewer validates them (ADR 0025). The answers are "
                    "only shown to students once they solve the case."
                ),
                "fields": (),
            },
        )
        return (*super().get_fieldsets(request, obj)[:1], notice, EDITORIAL_FIELDSET)
