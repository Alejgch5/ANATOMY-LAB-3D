from django import forms
from django.utils.translation import gettext_lazy as _

from .choices import ReviewAspect, ReviewDecision


class AcademicReviewForm(forms.Form):
    """Formulario del revisor. Las reglas (observaciones obligatorias, aspectos al devolver)
    las aplica el servicio, que es la única fuente de verdad."""

    decision = forms.ChoiceField(
        label=_("Decision"), choices=ReviewDecision.choices, widget=forms.RadioSelect
    )
    aspects = forms.MultipleChoiceField(
        label=_("Aspects reviewed"),
        choices=ReviewAspect.choices,
        required=False,
        widget=forms.CheckboxSelectMultiple,
    )
    observations = forms.CharField(
        label=_("Observations"),
        required=False,
        widget=forms.Textarea(attrs={"rows": 6, "cols": 80}),
        help_text=_("Required when returning for correction or leaving an observation."),
    )
    corrections = forms.CharField(
        label=_("Proposed corrections"),
        required=False,
        widget=forms.Textarea(attrs={"rows": 6, "cols": 80}),
        help_text=_("Exact text or data to change. The editors apply them in a new version."),
    )
