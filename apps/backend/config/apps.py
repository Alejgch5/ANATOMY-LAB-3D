from django.contrib.admin.apps import AdminConfig


class AnatomyLabAdminConfig(AdminConfig):
    """Administración de Django con el sitio por roles de config/admin.py.

    Vive en un módulo sin importaciones de modelos: Django lo carga mientras registra
    las aplicaciones.
    """

    default_site = "config.admin.AnatomyLabAdminSite"
