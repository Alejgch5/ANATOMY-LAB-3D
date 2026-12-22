from django.urls import path

from .api.views import detail_view, list_view
from .choices import LearningKind

urlpatterns = [
    path("items/", list_view(None, "Actividades publicadas"), name="learning-items"),
    path(
        "lessons/", list_view(LearningKind.LESSON, "Lecciones publicadas"), name="learning-lessons"
    ),
    path(
        "lessons/<slug:slug>/",
        detail_view(LearningKind.LESSON, "Lección publicada"),
        name="learning-lesson",
    ),
    path("tours/", list_view(LearningKind.TOUR, "Recorridos publicados"), name="learning-tours"),
    path(
        "tours/<slug:slug>/",
        detail_view(LearningKind.TOUR, "Recorrido publicado"),
        name="learning-tour",
    ),
    path(
        "dissections/",
        list_view(LearningKind.DISSECTION, "Disecciones guiadas publicadas"),
        name="learning-dissections",
    ),
    path(
        "dissections/<slug:slug>/",
        detail_view(LearningKind.DISSECTION, "Disección guiada publicada"),
        name="learning-dissection",
    ),
    path(
        "cases/", list_view(LearningKind.CASE, "Casos clínicos publicados"), name="learning-cases"
    ),
    path(
        "cases/<slug:slug>/",
        detail_view(LearningKind.CASE, "Caso clínico publicado"),
        name="learning-case",
    ),
]
