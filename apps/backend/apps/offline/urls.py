from django.urls import path

from . import api

urlpatterns = [
    path("packs/", api.PackListView.as_view(), name="offline-packs"),
    path("packs/<uuid:id>/", api.PackDetailView.as_view(), name="offline-pack"),
    path("packs/<uuid:id>/content/", api.PackContentView.as_view(), name="offline-pack-content"),
]
