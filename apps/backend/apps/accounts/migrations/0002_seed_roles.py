"""Crea el catálogo de roles de plataforma (tabla roles)."""

from django.db import migrations

ROLES = (
    ("STUDENT", "Consulta contenidos, explora modelos, realiza evaluaciones y sigue su progreso."),
    ("TEACHER", "Crea cursos, asigna actividades, gestiona grupos y consulta resultados."),
    ("ANATOMY_EDITOR", "Crea y edita estructuras, fichas y relaciones; valida contenido."),
    ("INSTITUTION_ADMIN", "Gestiona usuarios, cursos y grupos de su institución."),
    ("SYSTEM_ADMIN", "Administra la plataforma, los permisos, el contenido y la configuración."),
)


def create_roles(apps, schema_editor):
    Role = apps.get_model("accounts", "Role")
    for code, description in ROLES:
        Role.objects.update_or_create(code=code, defaults={"description": description})


def delete_roles(apps, schema_editor):
    Role = apps.get_model("accounts", "Role")
    Role.objects.filter(code__in=[code for code, _ in ROLES]).delete()


class Migration(migrations.Migration):
    dependencies = [("accounts", "0001_initial")]

    operations = [migrations.RunPython(create_roles, delete_roles)]
