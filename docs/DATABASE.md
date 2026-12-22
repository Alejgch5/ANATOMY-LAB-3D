# Base de datos

> PostgreSQL 17. Esquema actual: Fase 1 (cuentas y roles), Fase 2 (conocimiento anatómico,
> referencias, activos 3D y auditoría), Fase 5 (aprendizaje, progreso, glosario y
> bibliografía citada), Fase 6 (revisión académica y evaluaciones), Fase 7 (sincronización) y
> Fase 8 (instituciones y cursos). Las tablas de fases posteriores figuran como **previstas**.

## Convenciones

| Aspecto           | Convención                                                                                                                                                          |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Nombres           | Tablas en inglés, plural y `snake_case` (`anatomical_structures`), fijadas con `db_table`                                                                           |
| Claves primarias  | UUID en entidades expuestas por la API (`users`, entidades anatómicas); clave natural en catálogos estables (`roles.code`); `bigint` en tablas internas de relación |
| Fechas            | `timestamptz` en UTC (`USE_TZ = True`); la interfaz convierte a la hora local                                                                                       |
| Integridad        | Claves foráneas, restricciones `UNIQUE` y `CHECK` en la base de datos, no solo en la aplicación                                                                     |
| Borrado           | `on_delete` explícito en cada clave foránea (`CASCADE`, `PROTECT` o `SET_NULL`). En Django 5.2 lo aplica el ORM, no la base de datos                                |
| Normalización     | No se duplica información que pueda obtenerse de relaciones (sección 10 del documento maestro)                                                                      |
| Migraciones       | Migraciones de Django revisadas en cada cambio; la CI falla si falta alguna (`makemigrations --check`)                                                              |
| Datos de catálogo | Migraciones de datos idempotentes (p. ej., `0002_seed_roles`)                                                                                                       |
| Datos de prueba   | Fixtures y factorías claramente ficticios (`example.com`, «Ana Ficticia»); nunca como contenido anatómico validado                                                  |

## Esquema de la Fase 1: cuentas y roles

```mermaid
erDiagram
  users ||--o{ user_roles : "tiene"
  roles ||--o{ user_roles : "se asigna en"
  users |o--o{ user_roles : "concede (granted_by)"
  users ||--o{ token_blacklist_outstandingtoken : "emite"
  token_blacklist_outstandingtoken ||--o| token_blacklist_blacklistedtoken : "invalidado en"

  users {
    uuid id PK
    varchar email UK "minúsculas; único sin distinguir mayúsculas"
    varchar password "hash Argon2id"
    varchar first_name
    varchar last_name
    boolean is_active
    boolean is_staff
    boolean is_superuser
    timestamptz date_joined
    timestamptz last_login
  }
  roles {
    varchar code PK "STUDENT, TEACHER, ..."
    text description
  }
  user_roles {
    bigint id PK
    uuid user_id FK
    varchar role_id FK
    timestamptz granted_at
    uuid granted_by_id FK "nullable"
  }
```

### `users`

Modelo `apps.accounts.User` (hereda de `AbstractUser` sin `username`).

| Columna                                 | Tipo                | Notas                                                                                          |
| --------------------------------------- | ------------------- | ---------------------------------------------------------------------------------------------- |
| `id`                                    | `uuid` PK           | Generado por la aplicación (`uuid4`)                                                           |
| `email`                                 | `varchar(254)`      | Identificador de acceso; se guarda en minúsculas                                               |
| `password`                              | `varchar(128)`      | Hash Argon2id (PBKDF2 solo para verificar hashes antiguos)                                     |
| `first_name`, `last_name`               | `varchar(150)`      | Obligatorios en el registro                                                                    |
| `is_active`, `is_staff`, `is_superuser` | `boolean`           | Estado y acceso a la administración                                                            |
| `date_joined`, `last_login`             | `timestamptz`       | `last_login` se actualiza en cada inicio de sesión (señal `user_logged_in`), no al registrarse |
| `email_verified_at`                     | `timestamptz`, nulo | Cuándo se verificó el correo (Fase 5, ADR 0028); se vacía si cambia la dirección               |

Restricciones e índices: `users_pkey`, `users_email_key` (`UNIQUE (email)`),
`users_email_ci_unique` (`UNIQUE (lower(email))`, evita duplicados que solo difieren en
mayúsculas) y `users_email_..._like` (búsquedas por prefijo).

### `roles`

Catálogo de roles de plataforma, creado por la migración de datos `0002_seed_roles`:
`STUDENT`, `TEACHER`, `ANATOMY_EDITOR`, `INSTITUTION_ADMIN` y `SYSTEM_ADMIN`; la Fase 6 añade
`ACADEMIC_REVIEWER` (`accounts.0004`, [ADR 0032](decisions/0032-revision-academica-progresiva.md)). `VISITOR` no
se guarda: es cualquier petición anónima ([ADR 0005](decisions/0005-roles-en-tablas.md)).

### `user_roles`

Asignación de roles (ampliación justificada: el documento maestro lista `roles`, y una
relación muchos a muchos necesita su tabla intermedia).

| Columna         | Tipo                       | Notas                                                      |
| --------------- | -------------------------- | ---------------------------------------------------------- |
| `id`            | `bigint` PK                |                                                            |
| `user_id`       | `uuid` FK → `users`        | `CASCADE`: al borrar el usuario se borran sus asignaciones |
| `role_id`       | `varchar(32)` FK → `roles` | `PROTECT`: no se puede borrar un rol asignado              |
| `granted_at`    | `timestamptz`              |                                                            |
| `granted_by_id` | `uuid` FK → `users`, nulo  | `SET_NULL`; quién concedió el rol (auditoría básica)       |

Restricción `user_roles_user_role_unique (user_id, role_id)` e índices por cada clave
foránea.

### Tablas de terceros

| Tablas                                                                                              | Origen                        | Uso                                                                              |
| --------------------------------------------------------------------------------------------------- | ----------------------------- | -------------------------------------------------------------------------------- |
| `token_blacklist_outstandingtoken`, `token_blacklist_blacklistedtoken`                              | djangorestframework-simplejwt | Refresh tokens emitidos e invalidados (rotación y cierre de sesión)              |
| `auth_group`, `auth_permission`, `auth_group_permissions`, `users_groups`, `users_user_permissions` | Django                        | Permisos de la administración de Django (los roles de la plataforma no los usan) |
| `django_admin_log`, `django_content_type`, `django_migrations`, `django_session`                    | Django                        | Administración, migraciones y sesiones del panel de administración               |

Mantenimiento: la tarea diaria `accounts.flush_expired_tokens` (Celery beat, servicio
`beat` de Docker Compose) purga los refresh tokens caducados.

## Esquema de la Fase 2: conocimiento anatómico

Detalle funcional en [ANATOMY_DATA_MODEL](ANATOMY_DATA_MODEL.md). Todas las tablas
siguientes existen y tienen migraciones, restricciones y pruebas.

| Grupo               | Tablas                                                                                                                                                   | Notas                                                                                                                                                                       |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Catálogos           | `anatomical_systems`, `anatomical_regions`, `anatomical_disciplines`, `relationship_types`                                                               | Clave primaria = código estable. Sembrados por `anatomy.0002_seed_catalogs` (15, 24, 13 y 16 filas)                                                                         |
| Estructura          | `anatomical_structures`, `structure_names`, `structure_systems`, `structure_regions`, `structure_external_ids`, `structure_hierarchies`                  | Código `AL-000001` de la secuencia `anatomical_structure_code_seq`; un nombre preferido por idioma; un principal por sistema o región; jerarquía sin ciclos (CTE recursiva) |
| Detalles por tipo   | `muscle_details`, `nerve_details`, `bone_details`, `joint_details` (+ `joint_articular_surfaces`), `vessel_details`, `organ_details`, `ligament_details` | Relación 1:1 con la estructura; solo atributos propios                                                                                                                      |
| Partes              | `anatomical_landmarks`, `anatomical_variants`                                                                                                            | Prevalencia de 0 a 100 (`CHECK`)                                                                                                                                            |
| Relaciones          | `structure_relationships`                                                                                                                                | `CHECK`: sin autorrelación, calificador según el tipo y orden canónico de las simétricas. `UNIQUE NULLS NOT DISTINCT` contra duplicados                                     |
| Referencias         | `bibliographic_sources`, `citations`                                                                                                                     | DOI y PMID únicos; cada cita pertenece a una sola unidad (`CHECK`)                                                                                                          |
| Versiones y lectura | `content_versions`, `published_structures`, `published_hierarchy`, `published_relationships`, `published_variants`                                       | Solo los escribe el servicio editorial (ADR 0012). Índices GIN en los códigos de sistema y región y trigramas (`pg_trgm`) para la búsqueda                                  |
| Activos 3D          | `provenance_records`, `anatomical_assets`, `anatomical_asset_files`, `asset_structure_map`                                                               | Código `PRV-0001` de la secuencia `provenance_record_code_seq`; registro sembrado con las 4 fuentes en evaluación                                                           |
| Calidad             | `content_reports`, `audit_logs`                                                                                                                          | Reportes de usuarios y auditoría inmutable                                                                                                                                  |

Ampliaciones respecto a la sección 10 del documento maestro (permitidas: «las tablas pueden
ampliarse cuando sea necesario»):

- `anatomical_disciplines` y `relationship_types`;
- las tablas intermedias (`structure_systems`, `structure_regions`,
  `joint_articular_surfaces`);
- `structure_external_ids`;
- `anatomical_asset_files`;
- `provenance_records` (registro central exigido por la sección 14);
- `content_reports` (reporte de errores de la sección 17);
- las tablas de lectura publicadas.

Integridad: `on_delete` = `PROTECT` donde borrar rompería contenido (estructuras con
relaciones o hijos, fuentes citadas, procedencias con activos); `CASCADE` en las partes de
una unidad. La regla «solo se borra lo nunca publicado» la aplican los servicios y la
administración.

## Esquema de la Fase 5: aprendizaje y progreso

Detalle en los ADR [0029](decisions/0029-contenido-de-aprendizaje-y-su-publicacion.md),
[0030](decisions/0030-escenas-de-los-pasos-y-guia-en-el-visor.md) y
[0031](decisions/0031-progreso-del-estudiante-y-privacidad.md). Migraciones `learning.0001`,
`progress.0001`, `anatomy.0003` y `0004`, `references.0002`, `assets.0005` y `accounts.0003`;
las de las tablas de lectura rellenan los datos ya publicados.

| Grupo       | Tablas                                                                                                                                                                                             | Notas                                                                                                                                                                                                              |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Actividades | `learning_items` (común), `lessons` + `lesson_sections`, `guided_tours` + `tour_stops`, `dissection_guides` + `dissection_steps` (+ `dissection_step_removals`, `dissection_step_identifications`) | Herencia multitabla: cada tipo comparte la clave primaria de `learning_items`. Slug único; los pasos se ordenan por `order`. Las escenas son `jsonb` validado por la aplicación (ADR 0030)                         |
| Enlaces     | `learning_item_structures`, `learning_citations`                                                                                                                                                   | Estructuras clave ordenadas (`UNIQUE (item, structure)`) y citas con localizador                                                                                                                                   |
| Lectura     | `published_learning_items`, `published_terms`, `published_citations`                                                                                                                               | Solo las escribe la publicación. `published_learning_items` tiene índices GIN en `structure_ids` y de trigramas en `search_text`; `published_terms` es el glosario y `published_citations`, quién cita cada fuente |
| Progreso    | `learning_progress`, `structure_mastery`                                                                                                                                                           | `UNIQUE (user, item)` y `UNIQUE (user, structure)`; índice por usuario y última actividad. `CASCADE` al borrar el usuario (ADR 0031)                                                                               |
| Imágenes    | `anatomical_assets`: columnas `alt_text_es`, `alt_text_en`, `caption_es` y `caption_en`                                                                                                            | Las imágenes son activos de tipo `IMAGE`; para aprobarlas se exige `alt_text_es`                                                                                                                                   |

Correspondencia con la sección 10 del documento maestro: `lessons`, `learning_progress` y
`structure_mastery` existen con ese nombre. `learning_resources` no es una tabla aparte: las
actividades son `learning_items` (lecciones, recorridos y disecciones comparten sus datos) y
las imágenes, activos de tipo `IMAGE` con su procedencia, como los modelos 3D. Las tablas de
pasos, enlaces y lectura son ampliaciones.

## Esquema de la Fase 6: revisión académica y primer contenido real

Detalle en los ADR [0032](decisions/0032-revision-academica-progresiva.md) y
[0033](decisions/0033-esqueleto-real-de-bodyparts3d.md). Migraciones `review.0001`,
`accounts.0004`, `core.0002`, `anatomy.0005` y `0006`, `learning.0002` y `0003` y
`assets.0006`.

| Grupo              | Tablas o columnas                                                                                                                                    | Notas                                                                                                                                                                                                                                                                                     |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Revisión académica | `academic_reviewer_profiles`, `academic_reviews`                                                                                                     | Perfil (titulación, centro, especialidad) 1:1 con el usuario. Historial inmutable por versión publicada (tipo y id de la unidad, versión, revisor, decisión, aspectos `text[]`, observaciones, correcciones); `CHECK`: devolver u observar exige observaciones; índice por unidad y fecha |
| Lectura publicada  | `published_structures`, `published_relationships` y `published_learning_items`: `academic_status`, `academic_reviewed_at` y `prepared_by` (`uuid[]`) | Estado de la revisión de la versión publicada (con índice) y quién la envió y verificó, que no puede revisarla. Las migraciones de datos dejan lo ficticio como «no aplicable» y lo real como pendiente                                                                                   |
| Auditoría          | `audit_logs.action`: `ACADEMIC_REVIEW`                                                                                                               | Cada revisión registrada                                                                                                                                                                                                                                                                  |
| Procedencia        | `provenance_records` (datos)                                                                                                                         | PRV-0002 (BodyParts3D) con los datos verificados el 13-12-2026; PRV-0004 (OpenStax) corregido a CC BY-NC-SA 4.0                                                                                                                                                                           |

El primer contenido real (el esqueleto: 147 estructuras, un activo con tres archivos y 242
nodos mapeados) no lo crea una migración sino `import_bodyparts3d_skeleton`, que publica por el
flujo editorial.

### Laboratorio de evaluación y casos clínicos

Detalle en el [ADR 0040](decisions/0040-laboratorio-de-evaluacion.md). Migraciones
`assessments.0001` y `0002`, `progress.0002`, `learning.0004`, `anatomy.0007` y `review.0002`.

| Grupo          | Tablas o columnas                                                                                                             | Notas                                                                                                                                                                                                                                                                                   |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Evaluaciones   | `assessments`                                                                                                                 | Configuración (tipos `text[]`, sistemas y regiones `text[]`, modelo 3D, número de preguntas, tiempos, modo, umbral, publicada). Sin afirmaciones anatómicas: sin flujo de cuatro ojos                                                                                                   |
| Intentos       | `assessment_attempts`, `assessment_items`                                                                                     | El intento (usuario, evaluación o caso, ajustes `jsonb`, semilla, plazo, estado, puntuación) y cada pregunta congelada con su clave de corrección, su retroalimentación, la clasificación de la estructura y la respuesta. `UNIQUE (attempt, position)`. `CASCADE` al borrar el usuario |
| Dominio        | `structure_mastery`: `times_assessed`, `times_correct`, `correct_streak`, `last_assessed_at`, `mastered_at`; nivel `MASTERED` | Tres respuestas correctas seguidas la dejan dominada; un fallo la devuelve a su nivel anterior                                                                                                                                                                                          |
| Casos clínicos | `clinical_cases` (herencia de `learning_items`), `clinical_questions`                                                         | Presentación bilingüe; preguntas ordenadas con opciones de la A a la E, la correcta, la explicación y la estructura opcional (`PROTECT`). Versiones con el tipo `CASE` en `content_versions` y `academic_reviews`                                                                       |

Correspondencia con la sección 10 del documento maestro: `quizzes` y `spotter_exams` son
`assessments` (el modo y los tipos de pregunta); `questions` y `spotter_items`, las preguntas
congeladas de `assessment_items` (se generan en cada intento); `answers`, las opciones de cada
pregunta; `attempts`, `assessment_attempts`; `responses`, la respuesta guardada en cada
pregunta; y `grades`, la puntuación del intento. `clinical_cases` y `clinical_questions` existen
con ese nombre, en la aplicación `learning`.

## Esquema de la Fase 8: instituciones y cursos

Detalle en los ADR [0045](decisions/0045-instituciones-membresias-e-invitaciones.md),
[0046](decisions/0046-cursos-grupos-y-evaluaciones-institucionales.md) y
[0047](decisions/0047-datos-de-estudiantes-en-las-instituciones.md). Migraciones
`institutions.0001` y `assessments.0003`.

```mermaid
erDiagram
  institutions ||--o{ memberships : "tiene"
  users ||--o{ memberships : "es miembro"
  institutions ||--o{ institution_invitations : "invita"
  institutions ||--o{ courses : "ofrece"
  courses ||--o{ course_groups : "divide en"
  courses ||--o{ enrollments : "inscribe"
  users ||--o{ enrollments : "participa"
  course_groups |o--o{ enrollments : "agrupa (estudiantes)"
  courses ||--o{ course_modules : "organiza"
  course_modules ||--o{ course_items : "contiene"
  course_items }o--o| learning_items : "actividad (PROTECT)"
  course_items |o--o| assessments : "evaluación del curso (PROTECT)"
  course_items }o--o{ course_groups : "course_item_groups"
```

| Tabla                     | Contenido                                                                                                                                                                    | Restricciones                                                                                               |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `institutions`            | Nombre, país (ISO 3166-1 alfa-2), web, dominios de correo (`text[]`, opcionales), activa y `is_fictitious`                                                                   | La crea la administración del sistema                                                                       |
| `memberships`             | Usuario, institución y rol (`STUDENT`, `TEACHER`, `INSTITUTION_ADMIN`), quién lo concedió y cuándo                                                                           | `UNIQUE (institution, user, role)`: una fila por rol                                                        |
| `institution_invitations` | Correo (minúsculas), rol, quién invita, caducidad (14 días) y aceptada, rechazada o anulada                                                                                  | Una sola invitación abierta por institución, correo y rol (`UNIQUE` condicional)                            |
| `courses`                 | Institución, título, código de la asignatura, periodo, descripción, estado (`DRAFT`, `ACTIVE`, `ARCHIVED`), código para entrar y si admite entrar                            | `join_code` único: 8 caracteres sin 0, O, 1, I ni L                                                         |
| `course_groups`           | Grupos dentro del curso                                                                                                                                                      | Nombre único en el curso                                                                                    |
| `enrollments`             | Usuario, curso, rol (`TEACHER` o `STUDENT`) y grupo                                                                                                                          | `UNIQUE (course, user)`; `CHECK`: solo los estudiantes tienen grupo                                         |
| `course_modules`          | Módulos ordenados (`position`)                                                                                                                                               | —                                                                                                           |
| `course_items`            | Elemento ordenado del módulo: actividad publicada o evaluación del curso; indicaciones, ventana (`available_from`, `due_at`), intentos (1-20) y cuándo se ven los resultados | `CHECK`: el tipo concuerda con su destino; la evaluación es 1:1 (`OneToOne`) y las dos claves son `PROTECT` |
| `course_item_groups`      | Grupos a los que va un elemento (ninguno: todo el curso)                                                                                                                     | —                                                                                                           |

En `assessments`, `scope` (`PUBLIC` o `COURSE`): las evaluaciones del curso no salen en el
laboratorio público. En `assessment_attempts`, `results_available_at` y `mastery_pending`: el
dominio de las estructuras se aplica cuando se pueden ver los resultados (tarea periódica
`assessments.release-results`). La auditoría (`audit_logs`) registra invitaciones, roles,
cursos, grupos, docentes y elementos.

## Esquema de la Fase 9: planes, suscripciones y licencias

Detalle en los ADR [0048](decisions/0048-planes-y-permisos-premium.md),
[0049](decisions/0049-suscripciones-y-pagos.md) y
[0050](decisions/0050-licencias-institucionales.md). Migraciones `subscriptions.0001` y
`learning.0005`. **Ninguna tabla guarda datos de tarjetas**: solo referencias del proveedor.

```mermaid
erDiagram
  users ||--o{ billing_customers : "cliente en el proveedor"
  users ||--o{ subscriptions : "suscribe"
  users ||--o{ checkout_sessions : "paga"
  checkout_sessions }o--o| subscriptions : "crea"
  institutions ||--o{ institution_licenses : "contrata"
```

| Tabla                  | Contenido                                                                                                                                                                                   | Restricciones                                                                                                                 |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `billing_customers`    | Usuario, proveedor y su referencia del cliente                                                                                                                                              | `UNIQUE (provider, provider_customer_id)` y `UNIQUE (user, provider)`                                                         |
| `subscriptions`        | Usuario, plan (`PLUS`), proveedor (`manual` para las concesiones), referencia, estado, fin del periodo, cancelación al final, fechas de cancelación y fin, último evento, quién la concedió | Una sola abierta por persona (`UNIQUE` condicional sobre `TRIALING`, `ACTIVE`, `PAST_DUE`); referencia única si no está vacía |
| `checkout_sessions`    | Sesión de pago: usuario, plan, proveedor, referencia, `url`, estado (`OPEN`, `COMPLETED`, `FAILED`, `CANCELED`, `EXPIRED`), caducidad y la suscripción creada                               | —                                                                                                                             |
| `billing_events`       | Eventos firmados del proveedor: identificador, tipo, cuerpo (`jsonb`) y resultado                                                                                                           | `UNIQUE (provider, event_id)`: cada evento se aplica una vez                                                                  |
| `institution_licenses` | Institución, inicio y fin, plazas de estudiantes y docentes (vacías: sin límite), `includes_plus`, suspendida, referencia del contrato, notas y quién la registró                           | `CHECK`: el fin no es anterior al inicio                                                                                      |

En `learning_items` y `published_learning_items`, `access` (`FREE` o `PLUS`, por defecto `FREE`):
la instantánea publicada lleva el acceso de la versión. La tarea periódica `subscriptions.expire`
(cada hora) cierra las suscripciones vencidas y las de cobro fallido tras 7 días de gracia. La
auditoría (`audit_logs`) registra los pagos empezados, las cancelaciones y los eventos aplicados.

## Tablas previstas

### Educativas (Fases 5, 6 y 8)

| Tablas                                                                                                 | Fase                                                     | Módulo                                                          |
| ------------------------------------------------------------------------------------------------------ | -------------------------------------------------------- | --------------------------------------------------------------- |
| `users`, `roles` (+ `user_roles`)                                                                      | 1                                                        | `accounts` (hecho)                                              |
| `lessons`, `learning_progress`, `structure_mastery` (y `learning_resources`, ver la Fase 5)            | 5                                                        | `learning`, `progress` (hecho)                                  |
| `profiles`                                                                                             | Por decidir: hoy no hay datos de perfil fuera de `users` | `accounts`                                                      |
| `quizzes`, `questions`, `answers`, `spotter_exams`, `spotter_items`, `attempts`, `responses`, `grades` | 6                                                        | `assessments` (hecho, con otros nombres)                        |
| `clinical_cases`, `clinical_questions`                                                                 | 6                                                        | `learning` (hecho)                                              |
| `institutions`, `memberships`, `courses`, `course_modules`, `enrollments`                              | 8                                                        | `institutions` (hecho; además invitaciones, grupos y elementos) |

Fases y módulos **propuestos**.

### Referencia y administración pendientes

| Tablas                      | Fase                                                                       | Módulo                                                                                    |
| --------------------------- | -------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `notifications`             | **Propuesta**: tras la 8 (la Fase 8 solo envía el correo de la invitación) | `notifications`                                                                           |
| `subscriptions`, `payments` | 9                                                                          | `subscriptions` (hecho: suscripciones, sesiones de pago y eventos; sin datos de tarjetas) |

## Búsqueda

Implementada en la Fase 2 sobre `published_structures.search_text`:

- todos los nombres (los tres idiomas y todos los tipos) y el código, sin tildes ni
  mayúsculas;
- búsqueda por subcadena con un índice GIN de trigramas (`pg_trgm`);
- cada palabra buscada debe aparecer.

La Fase 4 («Buscador») añadió sobre la misma base:

- **tolerancia a erratas:** una palabra de 4 letras o más coincide también con palabras
  parecidas (`search_text %> término`, similitud de trigramas por palabra de al menos
  `pg_trgm.word_similarity_threshold`, 0,6 por defecto), de modo que «nervo» encuentra
  «nervio». Las palabras más cortas solo coinciden como texto exacto;
- **orden por relevancia** cuando no se pide otro orden: primero la mayor similitud por
  palabra entre la consulta y los nombres (`word_similarity`) y, a igualdad, la mayor
  similitud con el conjunto (`similarity`), que adelanta los nombres más específicos.

Ambos parámetros son iniciales y no se han medido con contenido real. Solo se introducirá un
motor externo si las mediciones lo justifican.

## Operación

| Aspecto             | Configuración                                                                 |
| ------------------- | ----------------------------------------------------------------------------- |
| Conexiones          | `CONN_MAX_AGE=60` s con comprobación de salud; `connect_timeout=5` s          |
| Pruebas             | pytest crea y destruye `test_anatomy_lab` en el mismo servidor                |
| Desarrollo          | Volumen `postgres-data` de Docker Compose (`docker compose down -v` lo borra) |
| Copias de seguridad | Fase 10, con el proveedor administrado ([DEPLOYMENT](DEPLOYMENT.md))          |
| Consola             | `docker compose exec db psql -U anatomy_lab -d anatomy_lab`                   |
