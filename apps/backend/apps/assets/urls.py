from django.urls import path

from . import api

urlpatterns = [
    path(
        "structures/<uuid:id>/assets/",
        api.StructureAssetsView.as_view(),
        name="anatomy-structure-assets",
    ),
    path("assets/", api.AssetListView.as_view(), name="anatomy-assets"),
    path(
        "assets/<uuid:id>/manifest/", api.AssetManifestView.as_view(), name="anatomy-asset-manifest"
    ),
]
