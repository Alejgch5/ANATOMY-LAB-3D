from django.urls import path

from .api import glossary, views

urlpatterns = [
    path("systems/", views.SystemListView.as_view(), name="anatomy-systems"),
    path("regions/", views.RegionListView.as_view(), name="anatomy-regions"),
    path("disciplines/", views.DisciplineListView.as_view(), name="anatomy-disciplines"),
    path(
        "relationship-types/",
        views.RelationshipTypeListView.as_view(),
        name="anatomy-relationship-types",
    ),
    path("structures/", views.StructureListView.as_view(), name="anatomy-structures"),
    path(
        "structures/<uuid:id>/",
        views.StructureDetailView.as_view(),
        name="anatomy-structure-detail",
    ),
    path(
        "structures/<uuid:id>/relations/",
        views.StructureRelationsView.as_view(),
        name="anatomy-structure-relations",
    ),
    path("variants/", views.VariantListView.as_view(), name="anatomy-variants"),
    path("terms/", glossary.GlossaryView.as_view(), name="anatomy-terms"),
    path("terms/index/", glossary.GlossaryIndexView.as_view(), name="anatomy-terms-index"),
    path("reports/", views.ContentReportCreateView.as_view(), name="anatomy-reports"),
]
