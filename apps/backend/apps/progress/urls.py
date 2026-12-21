from django.urls import path

from apps.learning.choices import LearningKind

from .api.views import (
    ActivityCompleteView,
    ActivityHistoryView,
    ActivityProgressView,
    DashboardView,
    StructureProgressView,
    SyncView,
)

KIND_PATHS = {
    "lessons": LearningKind.LESSON,
    "tours": LearningKind.TOUR,
    "dissections": LearningKind.DISSECTION,
}

urlpatterns = [
    path("dashboard/", DashboardView.as_view(), name="progress-dashboard"),
    path("activities/", ActivityHistoryView.as_view(), name="progress-activities"),
    path("structures/", StructureProgressView.as_view(), name="progress-structures"),
    path("sync/", SyncView.as_view(), name="progress-sync"),
]
for segment, kind in KIND_PATHS.items():
    urlpatterns += [
        path(
            f"activities/{segment}/<slug:slug>/",
            ActivityProgressView.as_view(kind=kind),
            name=f"progress-{segment}",
        ),
        path(
            f"activities/{segment}/<slug:slug>/complete/",
            ActivityCompleteView.as_view(kind=kind),
            name=f"progress-{segment}-complete",
        ),
    ]
