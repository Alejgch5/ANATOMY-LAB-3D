"""Rutas de la versión 1 de la API REST (prefijo /api/v1/).

Cada módulo de dominio expone sus propias rutas; aquí solo se componen.
"""

from django.conf import settings
from django.urls import include, path
from drf_spectacular.views import SpectacularAPIView, SpectacularSwaggerView

from apps.core.views import HealthView, LiveView, SchedulerHealthView

urlpatterns = [
    path("health/", HealthView.as_view(), name="health"),
    # Salud por niveles (ADR 0053): vida del proceso y latido de las tareas periódicas.
    path("health/live/", LiveView.as_view(), name="health-live"),
    path("health/scheduler/", SchedulerHealthView.as_view(), name="health-scheduler"),
    path("auth/", include("apps.accounts.urls.auth")),
    path("users/", include("apps.accounts.urls.users")),
    path("anatomy/", include("apps.anatomy.urls")),
    path("anatomy/", include("apps.assets.urls")),
    path("learning/", include("apps.learning.urls")),
    path("progress/", include("apps.progress.urls")),
    path("assessments/", include("apps.assessments.urls")),
    path("offline/", include("apps.offline.urls")),
    path("references/", include("apps.references.urls")),
    path("institutions/", include("apps.institutions.urls.institutions")),
    path("courses/", include("apps.institutions.urls.courses")),
    path("billing/", include("apps.subscriptions.urls")),
]

if settings.API_DOCS_ENABLED:
    urlpatterns += [
        path("schema/", SpectacularAPIView.as_view(), name="schema"),
        path("docs/", SpectacularSwaggerView.as_view(url_name="schema"), name="docs"),
    ]
