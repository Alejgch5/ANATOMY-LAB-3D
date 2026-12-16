"""Revisión académica dentro de la administración editorial (ADR 0032).

``AcademicReviewAdminMixin`` añade a las fichas de estructuras, relaciones y actividades:
el estado de la revisión de la versión publicada, un enlace al formulario del revisor y el
historial de revisiones de la unidad.
"""

from typing import Any

from django.contrib import admin, messages
from django.contrib.admin.utils import unquote
from django.core.exceptions import PermissionDenied
from django.http import Http404, HttpRequest, HttpResponse, HttpResponseRedirect
from django.template.response import TemplateResponse
from django.urls import path, reverse
from django.utils import formats
from django.utils.translation import gettext as _
from django.utils.translation import gettext_lazy

from apps.core.editorial import AcademicStatus

from .forms import AcademicReviewForm
from .services import ReviewError, history, published_version, record_review, review_blockers


class AcademicStatusFilter(admin.SimpleListFilter):
    """Filtra por el estado de la revisión académica de la versión publicada."""

    title = gettext_lazy("academic review")
    parameter_name = "academic_status"

    def lookups(self, request: HttpRequest, model_admin: Any) -> list[tuple[str, str]]:
        return [(value, label) for value, label in AcademicStatus.choices]

    def queryset(self, request: HttpRequest, queryset: Any) -> Any:
        if self.value() in AcademicStatus.values:
            return queryset.filter(published__academic_status=self.value())
        return queryset


class AcademicReviewAdminMixin:
    review_template = "admin/review/academic_review_form.html"

    def get_urls(self) -> list:
        info = self.opts.app_label, self.opts.model_name
        custom = [
            path(
                "<path:object_id>/academic-review/",
                self.admin_site.admin_view(self.academic_review_view),
                name="{}_{}_academic_review".format(*info),
            )
        ]
        return custom + super().get_urls()

    def _url(self, obj: Any, name: str) -> str:
        info = self.opts.app_label, self.opts.model_name
        return reverse(f"{self.admin_site.name}:{info[0]}_{info[1]}_{name}", args=[obj.pk])

    def get_object_links(self, request: HttpRequest, obj: Any) -> list[tuple[str, str]]:
        links = super().get_object_links(request, obj)
        if obj.version:
            links.append((_("Academic review"), self._url(obj, "academic_review")))
        return links

    def get_status_summary(self, request: HttpRequest, obj: Any) -> list[tuple[str, str]]:
        summary = super().get_status_summary(request, obj)
        published = published_version(obj)
        if published is not None:
            status = published.get_academic_status_display()
            if published.academic_reviewed_at:
                date = formats.date_format(published.academic_reviewed_at, "SHORT_DATE_FORMAT")
                status = f"{status} ({date})"
            summary.append(
                (
                    _("Academic review of version %(version)s") % {"version": published.version},
                    status,
                )
            )
        return summary

    def academic_review_view(self, request: HttpRequest, object_id: str) -> HttpResponse:
        obj = self.get_object(request, unquote(object_id))
        if obj is None:
            raise Http404
        if not self.has_view_permission(request, obj):
            raise PermissionDenied
        published = published_version(obj)
        blockers = review_blockers(obj, request.user, published)
        form = AcademicReviewForm(request.POST if request.method == "POST" else None)
        if request.method == "POST" and not blockers and form.is_valid():
            try:
                record_review(obj, request.user, **form.cleaned_data)
            except ReviewError as exc:
                for message in exc.messages:
                    form.add_error(None, message)
            else:
                self.message_user(request, _("Academic review recorded."), messages.SUCCESS)
                return HttpResponseRedirect(self._url(obj, "change"))
        context = {
            **self.admin_site.each_context(request),
            "opts": self.opts,
            "object": obj,
            "published": published,
            "blockers": blockers,
            "form": form,
            "reviews": history(obj),
            "change_url": self._url(obj, "change"),
            "title": _("Academic review"),
        }
        return TemplateResponse(request, self.review_template, context)
