# 0047. Datos de estudiantes en las instituciones

- Estado: Aceptada (propuesta técnica; la política legal está pendiente del responsable)
- Fecha: 2026-12-22

## Problema

Hasta la Fase 7, cada usuario solo ve sus propios datos (ADR 0031 y 0040). La Fase 8 da a los
docentes acceso a «los resultados de sus estudiantes» y a la administración institucional, a
«estadísticas institucionales». Son datos personales de estudiantes, y la política de privacidad
y su jurisdicción son una decisión pendiente del responsable del proyecto, «necesaria antes de
datos reales de usuarios (Fase 8)» ([PROJECT_MASTER](../PROJECT_MASTER.md)).

Hay que construir la funcionalidad sin presuponer esa decisión y de forma que la cumpla después.

## Alternativas

1. **Acceso amplio**: el docente ve todo el progreso y todas las estadísticas de sus
   estudiantes, y la administración, los resultados individuales.
2. **Minimización** (privacidad desde el diseño): cada rol ve solo lo que necesita para su
   función, el estudiante sabe qué se comparte y lo deja de compartir al salir.

## Decisión

Opción 2.

### Qué ve cada rol

| Rol                          | Ve                                                                                                                                                                                     | No ve                                                                                                                                   |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Docente de un curso          | Nombre, correo y grupo de sus estudiantes; su progreso en las actividades del curso; sus intentos de las evaluaciones del curso (puntuación, fechas, aprobado); estadísticas del curso | La práctica libre, las evaluaciones públicas, otras actividades, el dominio por estructura y las estadísticas personales del estudiante |
| Administración institucional | Lista de miembros (nombre, correo, roles); cursos; estadísticas agregadas                                                                                                              | Resultados individuales (salvo en los cursos en los que también es docente)                                                             |
| Estudiante                   | Sus datos y, en cada curso, qué ven sus docentes                                                                                                                                       | Los datos de otros estudiantes                                                                                                          |

### Entrada voluntaria e informada

- Se entra en una institución por invitación aceptada (ADR 0045) o en un curso con su código.
- Antes de entrar en un curso, la app dice qué verán sus docentes.

### Salida y baja

- El estudiante puede salir de un curso, y el docente, darlo de baja. En los dos casos los
  docentes dejan de ver sus datos.
- Los intentos siguen siendo del estudiante: los conserva en su historial.
- Dejar una institución saca de todos sus cursos.
- Borrar la cuenta borra las membresías, las inscripciones, el progreso y los intentos.

### Exportación

- Los docentes pueden exportar las calificaciones de su curso en CSV, solo con los datos de la
  tabla anterior.
- La web recuerda al descargarlo que contiene datos personales.

### Sin terceros

No hay analítica de terceros ni acceso desde la administración de Django a los resultados
(sigue el ADR 0031).

## Justificación

La minimización y la entrada voluntaria son la base de cualquier marco de protección de datos
de estudiantes. Así, la decisión legal pendiente puede ajustar plazos y bases jurídicas sin
rehacer el modelo de acceso.

## Consecuencias

- **Pendiente del responsable antes de usar datos reales**: jurisdicción y política de
  privacidad, base legal del tratamiento por la institución (contrato o consentimiento),
  retención de las calificaciones de cursos archivados y acuerdos de encargo del tratamiento con
  las universidades.
- Hasta entonces, la plataforma universitaria se usa con datos FICTICIOS de desarrollo.
- Si la decisión pide conservar las calificaciones tras una baja (por ejemplo, actas), habrá que
  añadir esa retención explícita; hoy la baja retira el acceso.
