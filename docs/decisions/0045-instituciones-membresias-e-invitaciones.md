# 0045. Instituciones, membresías e invitaciones

- Estado: Aceptada
- Fecha: 2026-12-22

## Problema

La Fase 8 pide «Docentes. Instituciones. Grupos. Cursos. Evaluaciones institucionales» y la
sección 12 del documento maestro reparte los permisos:

- **Docente**: crear cursos, asignar actividades, gestionar grupos y consultar los resultados de
  sus estudiantes.
- **Administrador institucional**: gestionar usuarios, cursos y grupos, y consultar las
  estadísticas institucionales.
- «Implementar autorización en el backend. No depender exclusivamente de ocultar botones en el
  frontend».

Hasta ahora los roles son de plataforma (`user_roles`, ADR 0005). Un docente lo es en una
universidad concreta, y una persona puede ser docente en una y estudiante en otra. Además,
quien entra en una institución pasa a compartir datos con ella (ADR 0047), así que la entrada
tiene que ser voluntaria y verificable.

## Alternativas

1. **Roles de plataforma** (TEACHER e INSTITUTION_ADMIN globales). No dicen de qué institución
   es cada docente ni separan los datos de una universidad de los de otra.
2. **Membresías por institución** (usuario, institución, rol), como preveía el ADR 0005.
3. **Alta directa por la administración institucional** (añadir a cualquier usuario por su
   correo). Mete a una persona en una institución sin que lo sepa ni lo acepte.
4. **Invitación por correo que la persona acepta**, con el correo verificado.

## Decisión

Opciones 2 y 4, en una app nueva, `institutions`.

### Instituciones

- Tabla `institutions`: nombre, país (ISO 3166-1), web, dominios de correo y marca
  `is_fictitious`.
- Las crea la **administración del sistema** (SYSTEM_ADMIN), en la administración de Django,
  con su primera persona administradora. La Fase 9 decidirá cómo se contratan (plan
  INSTITUTION).
- **Dominios de correo** (opcional; por ejemplo, `universidad.edu`): si los hay, para entrar en
  un curso con su código hace falta un correo verificado de esos dominios.
- Una institución desactivada no admite entradas nuevas ni cambios, pero se puede consultar.

### Membresías

- Tabla `memberships`: usuario, institución, rol (STUDENT, TEACHER o INSTITUTION_ADMIN), quién
  la creó y cuándo.
- Una persona puede tener varios roles en la misma institución (por ejemplo, docente y
  coordinadora), una fila por rol.
- Quien entra en un curso con su código pasa a ser STUDENT de su institución.
- Los roles de plataforma no cambian: TEACHER como rol de plataforma no da acceso a ninguna
  institución.

### Invitaciones

- La administración institucional invita a un correo con un rol (`institution_invitations`).
  El correo avisa con un enlace a la web; la invitación caduca a los 14 días y se puede
  revocar.
- **Para aceptarla hace falta haber iniciado sesión con ese mismo correo, verificado**, aunque
  el registro no exija la verificación (ADR 0034). Es la prueba de identidad: sin ella,
  cualquiera podría registrarse con el correo de otra persona y quedarse con su rol de docente.
- La persona ve sus invitaciones pendientes en la app y puede aceptarlas o rechazarlas. No hay
  token en el enlace: la identidad la prueba el correo verificado.

### Permisos (en el backend)

| Acción                                              | Quién                                                      |
| --------------------------------------------------- | ---------------------------------------------------------- |
| Crear y desactivar instituciones                    | SYSTEM_ADMIN (administración de Django)                    |
| Invitar, cambiar roles y dar de baja a los miembros | INSTITUTION_ADMIN de esa institución                       |
| Ver la lista de miembros                            | INSTITUTION_ADMIN de esa institución                       |
| Crear cursos                                        | TEACHER o INSTITUTION_ADMIN de esa institución             |
| Gestionar un curso (contenido, grupos, estudiantes) | Docentes del curso; la administración, sus datos generales |
| Estadísticas institucionales (agregadas)            | INSTITUTION_ADMIN de esa institución                       |
| Entrar en un curso con su código                    | Cualquier usuario con sesión (y el dominio, si lo hay)     |

SYSTEM_ADMIN y los superusuarios tienen acceso a todo, como en el resto de la API. La última
persona administradora de una institución no se puede dar de baja a sí misma.

## Justificación

- Las membresías separan los datos por institución y permiten los roles que pide el documento
  maestro sin tocar los de plataforma.
- La invitación aceptada con el correo verificado hace la entrada voluntaria y evita la
  suplantación; no necesita secretos nuevos (el correo ya funciona, ADR 0034).
- Que las instituciones las cree la administración del sistema deja para la Fase 9 el alta por
  contratación.

## Consecuencias

- Abrir el registro con instituciones reales necesita, además del correo de Resend, la política
  de datos de estudiantes (ADR 0047).
- En desarrollo, el seed FICTICIO crea una institución de ejemplo con su administración, un
  docente y un estudiante (solo con ANATOMY_ALLOW_FICTITIOUS_CONTENT, nunca en producción).
- Las invitaciones, las altas, los cambios de rol y las bajas quedan en el registro de
  auditoría de la Fase 2 (`audit_logs`), con quién lo hizo y cuándo.
