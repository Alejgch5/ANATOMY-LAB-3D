"""Rol de revisor académico (Fase 6, ADR 0025 y 0032)."""

from django.db import migrations, models

DESCRIPTION = (
    "Revisa el contenido anatómico y didáctico publicado: aprueba o devuelve para corrección "
    "con observaciones. Requiere la titulación registrada."
)


def create_role(apps, schema_editor):
    Role = apps.get_model("accounts", "Role")
    Role.objects.update_or_create(code="ACADEMIC_REVIEWER", defaults={"description": DESCRIPTION})


def delete_role(apps, schema_editor):
    apps.get_model("accounts", "Role").objects.filter(code="ACADEMIC_REVIEWER").delete()


class Migration(migrations.Migration):
    dependencies = [("accounts", "0003_user_email_verified_at")]

    operations = [
        migrations.AlterField(
            model_name="role",
            name="code",
            field=models.CharField(
                choices=[
                    ("STUDENT", "Student"),
                    ("TEACHER", "Teacher"),
                    ("ANATOMY_EDITOR", "Anatomy editor"),
                    ("ACADEMIC_REVIEWER", "Academic reviewer"),
                    ("INSTITUTION_ADMIN", "Institution administrator"),
                    ("SYSTEM_ADMIN", "System administrator"),
                ],
                max_length=32,
                primary_key=True,
                serialize=False,
                verbose_name="code",
            ),
        ),
        migrations.RunPython(create_role, delete_role),
    ]
