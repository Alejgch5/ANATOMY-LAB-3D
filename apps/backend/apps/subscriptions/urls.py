from django.urls import path

from .api import views

app_name = "billing"

urlpatterns = [
    path("plans/", views.PlansView.as_view(), name="plans"),
    path("me/", views.MyPlanView.as_view(), name="me"),
    path("checkout/", views.CheckoutView.as_view(), name="checkout"),
    path("subscription/cancel/", views.CancelView.as_view(), name="cancel"),
    path("subscription/resume/", views.ResumeView.as_view(), name="resume"),
    path("webhooks/<slug:provider>/", views.WebhookView.as_view(), name="webhook"),
    path(
        "simulated/checkout/<uuid:session_id>/",
        views.SimulatedSessionView.as_view(),
        name="simulated-session",
    ),
    path(
        "simulated/checkout/<uuid:session_id>/complete/",
        views.SimulatedCompleteView.as_view(),
        name="simulated-complete",
    ),
]
