# Base de datos

> PostgreSQL 17. Esquema actual: Fase 1 (cuentas y roles). Las tablas de fases posteriores
> figuran como **previstas**; su diseño detallado se aprobará en la fase correspondiente.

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

## Esquema actual (Fase 1)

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

| Columna                                 | Tipo           | Notas                                                                                          |
| --------------------------------------- | -------------- | ---------------------------------------------------------------------------------------------- |
| `id`                                    | `uuid` PK      | Generado por la aplicación (`uuid4`)                                                           |
| `email`                                 | `varchar(254)` | Identificador de acceso; se guarda en minúsculas                                               |
| `password`                              | `varchar(128)` | Hash Argon2id (PBKDF2 solo para verificar hashes antiguos)                                     |
| `first_name`, `last_name`               | `varchar(150)` | Obligatorios en el registro                                                                    |
| `is_active`, `is_staff`, `is_superuser` | `boolean`      | Estado y acceso a la administración                                                            |
| `date_joined`, `last_login`             | `timestamptz`  | `last_login` se actualiza en cada inicio de sesión (señal `user_logged_in`), no al registrarse |

Restricciones e índices: `users_pkey`, `users_email_key` (`UNIQUE (email)`),
`users_email_ci_unique` (`UNIQUE (lower(email))`, evita duplicados que solo difieren en
mayúsculas) y `users_email_..._like` (búsquedas por prefijo).

### `roles`

Catálogo de roles de plataforma, creado por la migración de datos `0002_seed_roles`:
`STUDENT`, `TEACHER`, `ANATOMY_EDITOR`, `INSTITUTION_ADMIN` y `SYSTEM_ADMIN`. `VISITOR` no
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

Mantenimiento pendiente: programar `python manage.py flushexpiredtokens` (tarea periódica de
Celery) para purgar tokens caducados ([SECURITY](SECURITY.md#pendientes)).

## Tablas previstas

Agrupación del documento maestro (sección 10) con la fase y el módulo **propuestos** para
implementarlas.
El diseño anatómico detallado está en [ANATOMY_DATA_MODEL](ANATOMY_DATA_MODEL.md).

### Anatómicas (Fase 2, módulos `anatomy`, `assets`)

`anatomical_systems`, `anatomical_regions`, `anatomical_structures`, `structure_names`,
`structure_hierarchies`, `structure_relationships`, `muscle_details`, `nerve_details`,
`bone_details`, `joint_details`, `vessel_details`, `organ_details`, `ligament_details`,
`anatomical_landmarks`, `anatomical_variants`, `anatomical_assets`, `asset_structure_map`.

**Propuestas** (pendientes de aprobación en la Fase 2):

- `relationship_types`: catálogo de tipos con su inverso y su categoría (topográfica o
  funcional), para guardar cada relación en un único sentido.
- `structure_external_ids`: identificadores externos (FMA, Terminologia Anatomica) para
  mapear modelos de BodyParts3D o Z-Anatomy.
- Regiones jerárquicas (`anatomical_regions.parent_id`): «Hombro» dentro de «Miembro
  superior».

### Educativas (Fases 5, 6 y 8)

| Tablas                                                                                                 | Fase | Módulo                 |
| ------------------------------------------------------------------------------------------------------ | ---- | ---------------------- |
| `users`, `roles` (+ `user_roles`)                                                                      | 1    | `accounts` (hecho)     |
| `profiles`                                                                                             | 5    | `accounts`             |
| `learning_resources`, `lessons`, `learning_progress`, `structure_mastery`                              | 5    | `learning`, `progress` |
| `quizzes`, `questions`, `answers`, `spotter_exams`, `spotter_items`, `attempts`, `responses`, `grades` | 6    | `assessments`          |
| `clinical_cases`, `clinical_questions`                                                                 | 6    | `clinical`             |
| `institutions`, `memberships`, `courses`, `course_modules`, `enrollments`                              | 8    | `institutions`         |

### Referencia y administración

| Tablas                               | Fase                                                      | Módulo                                                                  |
| ------------------------------------ | --------------------------------------------------------- | ----------------------------------------------------------------------- |
| `bibliographic_sources`, `citations` | 2                                                         | `references`                                                            |
| `content_versions`                   | 2                                                         | `anatomy` (versiones del contenido editorial)                           |
| `audit_logs`                         | 2 (**propuesta**: antes de abrir la edición de contenido) | `core`                                                                  |
| `notifications`                      | **Propuesta**: 8                                          | `notifications`                                                         |
| `subscriptions`, `payments`          | 9                                                         | `subscriptions` (sin datos de tarjetas: solo referencias del proveedor) |

## Búsqueda

**Propuesta** para la Fase 4: búsqueda de texto completo de PostgreSQL con las extensiones
`unaccent` (ignorar tildes) y `pg_trgm` (tolerancia a erratas) sobre los nombres en español,
inglés y latín y sus sinónimos. Solo se introducirá un motor externo si las mediciones lo
justifican.

## Operación

| Aspecto             | Configuración                                                                 |
| ------------------- | ----------------------------------------------------------------------------- |
| Conexiones          | `CONN_MAX_AGE=60` s con comprobación de salud; `connect_timeout=5` s          |
| Pruebas             | pytest crea y destruye `test_anatomy_lab` en el mismo servidor                |
| Desarrollo          | Volumen `postgres-data` de Docker Compose (`docker compose down -v` lo borra) |
| Copias de seguridad | Fase 10, con el proveedor administrado ([DEPLOYMENT](DEPLOYMENT.md))          |
| Consola             | `docker compose exec db psql -U anatomy_lab -d anatomy_lab`                   |
