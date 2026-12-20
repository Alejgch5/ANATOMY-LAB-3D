from django.urls import path

from .api.views import (
    AssessmentDetailView,
    AssessmentListView,
    AttemptDetailView,
    AttemptFinishView,
    AttemptItemAnswerView,
    AttemptItemOpenView,
    AttemptListView,
    StatisticsView,
)

urlpatterns = [
    path("", AssessmentListView.as_view(), name="assessments"),
    path("attempts/", AttemptListView.as_view(), name="assessment-attempts"),
    path("attempts/<uuid:attempt_id>/", AttemptDetailView.as_view(), name="assessment-attempt"),
    path(
        "attempts/<uuid:attempt_id>/finish/",
        AttemptFinishView.as_view(),
        name="assessment-attempt-finish",
    ),
    path(
        "attempts/<uuid:attempt_id>/items/<int:position>/open/",
        AttemptItemOpenView.as_view(),
        name="assessment-item-open",
    ),
    path(
        "attempts/<uuid:attempt_id>/items/<int:position>/answer/",
        AttemptItemAnswerView.as_view(),
        name="assessment-item-answer",
    ),
    path("statistics/", StatisticsView.as_view(), name="assessment-statistics"),
    path("<slug:slug>/", AssessmentDetailView.as_view(), name="assessment"),
]
