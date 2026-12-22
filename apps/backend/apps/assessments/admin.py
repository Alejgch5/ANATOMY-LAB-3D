"""Evaluaciones en la herramienta editorial (ADR 0040).

Solo se configuran las evaluaciones: no contienen afirmaciones anatómicas (las preguntas se
generan desde el contenido publicado), así que se publican con una marca. Los intentos y las
respuestas son datos personales y no se muestran aquí.
"""

from typing import Any

from django import forms
from django.contrib import admin
from django.http import HttpRequest
from django.utils import timezone
from django.utils.translation import gettext_lazy as _

from apps.anatomy.models import AnatomicalRegion, AnatomicalSystem
from apps.assets.choices import AssetStatus, AssetType
from apps.assets.models import AnatomicalAsset
from apps.core.admin import AuditedAdminMixin, RoleBasedAdminMixin

from .choices import AssessmentScope, QuestionKind
from .models import Assessment


class AssessmentForm(forms.ModelForm):
    kinds = forms.MultipleChoiceField(
        label=_("question types"),
        choices=QuestionKind.choices,
        widget=forms.CheckboxSelectMultiple,
    )
    system_codes = forms.MultipleChoiceField(
        label=_("systems"),
        required=False,
        widget=forms.CheckboxSelectMultiple,
        help_text=_("Empty means all of them."),
    )
    region_codes = forms.MultipleChoiceField(
        label=_("regions"),
        required=False,
        widget=forms.CheckboxSelectMultiple,
        help_text=_("Each region includes its subregions. Empty means all of them."),
    )

    class Meta:
        model = Assessment
        fields = (
            "title_es",
            "title_en",
            "slug",
            "description_es",
            "description_en",
            "kinds",
            "system_codes",
            "region_codes",
            "asset",
            "mode",
            "question_count",
            "time_limit_minutes",
            "station_seconds",
            "passing_percent",
            "is_published",
            "is_fictitious",
        )

    def __init__(self, *args: Any, **kwargs: Any) -> None:
        super().__init__(*args, **kwargs)
        self.fields["system_codes"].choices = list(
            AnatomicalSystem.objects.filter(is_active=True)
            .order_by("display_order", "code")
            .values_list("code", "name_es")
        )
        self.fields["region_codes"].choices = list(
            AnatomicalRegion.objects.filter(is_active=True)
            .order_by("display_order", "code")
            .values_list("code", "name_es")
        )
        if "asset" in self.fields:
            self.fields["asset"].queryset = AnatomicalAsset.objects.filter(
                asset_type=AssetType.MODEL_3D, status=AssetStatus.APPROVED
            )


@admin.register(Assessment)
class AssessmentAdmin(AuditedAdminMixin, RoleBasedAdminMixin, admin.ModelAdmin):
    form = AssessmentForm
    list_display = ("title_es", "slug", "mode", "question_count", "is_published", "is_fictitious")
    list_filter = ("is_published", "mode", "is_fictitious")
    search_fields = ("title_es", "title_en", "slug")
    prepopulated_fields = {"slug": ("title_es",)}
    readonly_fields = ("published_at", "created_by", "created_at", "updated_at")
    fieldsets = (
        (None, {"fields": ("title_es", "title_en", "slug", "description_es", "description_en")}),
        (_("Questions"), {"fields": ("kinds", "system_codes", "region_codes", "asset")}),
        (
            _("Conditions"),
            {
                "fields": (
                    "mode",
                    "question_count",
                    "time_limit_minutes",
                    "station_seconds",
                    "passing_percent",
                )
            },
        ),
        (
            _("Publication"),
            {
                "fields": (
                    "is_published",
                    "published_at",
                    "is_fictitious",
                    "created_by",
                    "created_at",
                    "updated_at",
                )
            },
        ),
    )

    def get_queryset(self, request: HttpRequest):
        # Las evaluaciones de los cursos las gestiona cada docente desde su curso (ADR 0046).
        return super().get_queryset(request).filter(scope=AssessmentScope.PUBLIC)

    def save_model(self, request: HttpRequest, obj: Assessment, form: Any, change: bool) -> None:
        if obj.is_published and obj.published_at is None:
            obj.published_at = timezone.now()
        elif not obj.is_published:
            obj.published_at = None
        super().save_model(request, obj, form, change)
