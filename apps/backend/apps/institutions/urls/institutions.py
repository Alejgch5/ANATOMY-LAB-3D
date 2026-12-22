from django.urls import path

from ..api.institutions import (
    InstitutionCourseListView,
    InstitutionDetailView,
    InstitutionListView,
    InstitutionReportView,
    InstitutionStatisticsView,
    InstitutionTeacherListView,
    InvitationAcceptView,
    InvitationDeclineView,
    InvitationListView,
    InvitationRevokeView,
    MemberDetailView,
    MemberListView,
    MyInvitationListView,
)

urlpatterns = [
    path("", InstitutionListView.as_view(), name="institutions"),
    path("invitations/", MyInvitationListView.as_view(), name="my-invitations"),
    path(
        "invitations/<uuid:invitation_id>/accept/",
        InvitationAcceptView.as_view(),
        name="invitation-accept",
    ),
    path(
        "invitations/<uuid:invitation_id>/decline/",
        InvitationDeclineView.as_view(),
        name="invitation-decline",
    ),
    path("<uuid:institution_id>/", InstitutionDetailView.as_view(), name="institution"),
    path("<uuid:institution_id>/members/", MemberListView.as_view(), name="institution-members"),
    path(
        "<uuid:institution_id>/members/<uuid:user_id>/",
        MemberDetailView.as_view(),
        name="institution-member",
    ),
    path(
        "<uuid:institution_id>/teachers/",
        InstitutionTeacherListView.as_view(),
        name="institution-teachers",
    ),
    path(
        "<uuid:institution_id>/invitations/",
        InvitationListView.as_view(),
        name="institution-invitations",
    ),
    path(
        "<uuid:institution_id>/invitations/<uuid:invitation_id>/",
        InvitationRevokeView.as_view(),
        name="institution-invitation",
    ),
    path(
        "<uuid:institution_id>/courses/",
        InstitutionCourseListView.as_view(),
        name="institution-courses",
    ),
    path(
        "<uuid:institution_id>/statistics/",
        InstitutionStatisticsView.as_view(),
        name="institution-statistics",
    ),
    path(
        "<uuid:institution_id>/report.csv",
        InstitutionReportView.as_view(),
        name="institution-report",
    ),
]
