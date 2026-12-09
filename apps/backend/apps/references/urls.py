from django.urls import path

from .api import CitedSourceDetailView, CitedSourceListView

urlpatterns = [
    path("sources/", CitedSourceListView.as_view(), name="references-sources"),
    path("sources/<uuid:id>/", CitedSourceDetailView.as_view(), name="references-source"),
]
