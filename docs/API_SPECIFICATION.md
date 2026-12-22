# Especificación de la API

> API REST de ANATOMY LAB 3D, versión del contrato **1.10.0** (1.0.0 en la Fase 1; la Fase 2
> añade el módulo anatómico, la Fase 3 el nombre de la estructura en cada nodo del
> manifiesto, la Fase 4 el recuento de regiones con sus subregiones y el filtro de activos
> por región con subregiones, la Fase 5 los correos de la cuenta, el aprendizaje, el
> progreso, el glosario, la bibliografía citada y las imágenes, la Fase 6 la revisión
> académica, la verificación obligatoria del correo, el laboratorio de evaluación, los casos
> clínicos y las estructuras dominadas, la Fase 7 la sesión de la app nativa, los paquetes
> sin conexión y la sincronización del progreso, la Fase 8 las instituciones, los cursos y las
> evaluaciones del curso, la Fase 9 los planes, las suscripciones, los pagos con un proveedor
> por adaptador y las licencias institucionales, y la Fase 10 la salud de vida y de las tareas
> periódicas y el identificador de petición, sin cambios incompatibles). La fuente de verdad es el
> esquema OpenAPI que genera el backend: `packages/api-client/openapi/schema.yaml`. Este
> documento explica las convenciones y resume los endpoints. Los ejemplos son respuestas
> reales del entorno de desarrollo con datos ficticios.

## Convenciones

| Aspecto                   | Convención                                                                                                                                                                         |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prefijo y versión         | `/api/v1/`. Un cambio incompatible exige `/api/v2/`; los compatibles suben la versión menor del contrato                                                                           |
| Formato                   | JSON (UTF-8) en peticiones y respuestas; nombres de campo en `snake_case`                                                                                                          |
| Autenticación             | `Authorization: Bearer <access token>` (JWT, 10 minutos). El refresh token viaja en la cookie `httpOnly` `alab_refresh`                                                            |
| Protección CSRF           | Los endpoints de `/api/v1/auth/` exigen `X-Requested-With: XMLHttpRequest`                                                                                                         |
| Permisos                  | Por defecto, autenticación obligatoria; los endpoints públicos lo declaran. Los permisos por rol se comprueban en el backend                                                       |
| Idioma                    | `Accept-Language: es` (por defecto) o `en` para los mensajes de `detail` y `errors`                                                                                                |
| Fechas                    | ISO 8601 en UTC (`2026-12-08T03:09:57.642466Z`)                                                                                                                                    |
| Identificadores           | UUID para los recursos expuestos                                                                                                                                                   |
| Paginación                | `?page=N&page_size=M` (20 por defecto, máximo 100). Respuesta `{count, next, previous, results}`                                                                                   |
| Filtros                   | `django-filter` por campo, `?search=` y `?ordering=` en los listados que lo declaren                                                                                               |
| Límites                   | Anónimos 120/min, autenticados 600/min, endpoints de inicio de sesión y registro 10/min (`429` con cabecera `Retry-After`)                                                         |
| Identificador de petición | Cada respuesta lleva `X-Request-ID` (Fase 10). Si la petición trae uno seguro (hasta 64 caracteres `A-Z a-z 0-9 . _ : -`), se conserva; si no, se genera. Aparece en los registros |
| Documentación interactiva | `/api/v1/docs/` (Swagger UI) y `/api/v1/schema/`, solo si `API_DOCS_ENABLED=true` (por defecto en desarrollo; desactivada en producción)                                           |

## Errores

Todas las respuestas de error de la API usan el mismo formato
([ADR 0009](decisions/0009-formato-uniforme-de-errores.md)):

```json
{
  "code": "validation_error",
  "detail": "Los datos enviados no son válidos.",
  "errors": {
    "password": [
      "La contraseña es demasiado corta. Debe contener por lo menos 10 caracteres.",
      "Esta contraseña es demasiado común.",
      "Esta contraseña es completamente numérica."
    ]
  }
}
```

- `code`: identificador estable para los clientes; no se traduce.
- `detail`: mensaje legible en el idioma pedido.
- `errors`: solo en `validation_error`; campo → mensajes (`non_field_errors` para errores
  generales).

| HTTP | `code`                | Cuándo                                                               |
| ---- | --------------------- | -------------------------------------------------------------------- |
| 400  | `validation_error`    | Datos no válidos                                                     |
| 400  | `bad_request`         | Petición mal formada (fuera de DRF)                                  |
| 401  | `not_authenticated`   | Falta el token, o no hay cookie de sesión al renovar                 |
| 401  | `invalid_credentials` | Correo o contraseña incorrectos (no revela si el correo existe)      |
| 401  | `token_not_valid`     | Token caducado, manipulado o ya usado                                |
| 401  | `account_unavailable` | Cuenta desactivada o eliminada al renovar la sesión                  |
| 403  | `permission_denied`   | Sin permiso, o falta la cabecera `X-Requested-With`                  |
| 404  | `not_found`           | Recurso inexistente                                                  |
| 405  | `method_not_allowed`  | Método no admitido                                                   |
| 429  | `throttled`           | Límite de peticiones superado                                        |
| 500  | `server_error`        | Error inesperado (el detalle solo queda en el registro del servidor) |

> Con `DEBUG=True` (desarrollo), una ruta inexistente bajo `/api/` muestra la página de
> depuración de Django en HTML. Con `DEBUG=False` (pruebas y producción) responde
> `{"code": "not_found", ...}`; las pruebas del backend lo verifican.

## Endpoints implementados

### `GET /api/v1/health/`

Público y sin límite de peticiones. `200` si PostgreSQL y Redis responden; `503` con el
mismo cuerpo si alguno falla. `Cache-Control: no-store`.

```json
{
  "status": "ok",
  "service": "anatomy-lab-3d-api",
  "version": "0.1.0",
  "timestamp": "2026-12-08T03:09:57.624432Z",
  "checks": {
    "database": { "status": "ok", "latency_ms": 9.52 },
    "cache": { "status": "ok", "latency_ms": 2.18 }
  }
}
```

### `GET /api/v1/health/live/` (Fase 10, 1.10.0)

Público y sin límite de peticiones: el proceso responde, sin consultar PostgreSQL ni Redis
(para el reinicio automático de la plataforma). `Cache-Control: no-store`.

```json
{ "status": "ok", "version": "0.1.0" }
```

### `GET /api/v1/health/scheduler/` (Fase 10, 1.10.0)

Público y sin límite de peticiones. `200` si el latido de las tareas periódicas (`core.heartbeat`,
que `beat` programa cada minuto y ejecuta un worker) tiene menos de
`SCHEDULER_MAX_AGE_SECONDS` (300 s); `503` si es más antiguo, si no hay ninguno o si Redis no
responde. `Cache-Control: no-store`.

```json
{
  "status": "ok",
  "last_heartbeat": "2026-12-22T13:31:41.602268Z",
  "age_seconds": 61.4,
  "max_age_seconds": 300
}
```

Las tres rutas de salud no se redirigen a HTTPS en producción: las usan las comprobaciones
internas por HTTP ([OPERATIONS](OPERATIONS.md#señales-de-salud)).

### `POST /api/v1/auth/register/`

Crea una cuenta con el rol `STUDENT` e inicia la sesión. Cabecera `X-Requested-With`
obligatoria; límite de 10 por minuto.

Petición:

```json
{
  "email": "ana.ficticia@example.com",
  "password": "********",
  "first_name": "Ana",
  "last_name": "Ficticia"
}
```

Respuesta `201`:

```http
Set-Cookie: alab_refresh=eyJ...; expires=...; HttpOnly; Max-Age=604800; Path=/api/v1/auth/; SameSite=Strict
Set-Cookie: alab_has_session=1; expires=...; Max-Age=604800; Path=/; SameSite=Strict
```

`alab_has_session` (Fase 10) es un indicador sin secreto que la web puede leer: si no está, no
hay sesión que renovar y la web no llama a `/auth/refresh/` al arrancar. No autoriza nada.

```json
{
  "access": "eyJ...",
  "access_expires_in": 600,
  "user": {
    "id": "b2c4a9cb-167b-4eee-ad41-99a387e26e8b",
    "email": "doc.1796699397@example.com",
    "first_name": "Ana",
    "last_name": "Ficticia",
    "email_verified": false,
    "roles": ["STUDENT"],
    "date_joined": "2026-12-08T03:09:57.642466Z"
  }
}
```

El registro envía el correo de verificación (desde 1.4.0; `email_verified` también es de
1.4.0).

Errores: `400` (datos no válidos, contraseña débil o correo ya registrado), `403`, `429`.
La contraseña necesita al menos 10 caracteres, no puede ser común, solo numérica ni
parecida al correo o al nombre. En producción las dos cookies llevan además `Secure`.

### `POST /api/v1/auth/login/`

Cuerpo `{ "email", "password" }`. Respuesta `200` con el mismo formato que el registro y
la cookie. Errores: `400`, `401 invalid_credentials`, `403`, `429`.

### `POST /api/v1/auth/refresh/`

Sin cuerpo. Usa la cookie, la invalida (rotación con lista negra) y devuelve un access token
nuevo y otra cookie. Si la cookie falta o no es válida responde `401` y borra las dos. Desde la
Fase 10, la web solo lo llama si existe el indicador `alab_has_session`, así que un visitante
sin sesión ya no recibe este `401` al cargarla.

### `POST /api/v1/auth/logout/`

Sin cuerpo. Invalida el refresh token de la cookie y borra las dos cookies. Idempotente: `204`
también sin sesión. Error: `403` sin la cabecera.

### `GET /api/v1/users/me/`

Requiere `Authorization: Bearer`. Devuelve el usuario autenticado (mismo objeto `user` que
el registro). Error: `401`.

Desde 1.5.0 incluye `email_verification_required`: si es `true` (registro abierto a usuarios
reales, [ADR 0034](decisions/0034-correo-con-resend-y-verificacion-obligatoria.md)), las
cuentas con `email_verified: false` pueden leer todo, pero guardar el progreso y crear reportes
de errores responden `403` con `code: "email_not_verified"`.

### Verificación del correo y restablecimiento de la contraseña (1.4.0)

Los enlaces de los correos llevan a la web (`WEB_APP_URL`), que llama a estos endpoints
([ADR 0028](decisions/0028-correos-de-la-cuenta-verificacion-y-restablecimiento.md)). Todos
exigen la cabecera `X-Requested-With` y comparten el límite de 10 peticiones por minuto del
registro y el inicio de sesión. Los correos salen en el idioma de la petición.

| Método y ruta                               | Cuerpo                    | Respuesta                                                                                |
| ------------------------------------------- | ------------------------- | ---------------------------------------------------------------------------------------- |
| `POST /api/v1/auth/email/verify/`           | `{ "token" }`             | `200 { "email_verified": true }`. Idempotente                                            |
| `POST /api/v1/auth/email/verification/`     | —                         | `202`: reenvía el enlace (requiere sesión). `409 already_verified` si ya está verificado |
| `POST /api/v1/auth/password/reset/`         | `{ "email" }`             | `202` con el mismo mensaje exista o no la cuenta                                         |
| `POST /api/v1/auth/password/reset/confirm/` | `{ "token", "password" }` | `204`: cambia la contraseña, cierra todas las sesiones y verifica el correo              |

```json
{
  "detail": "Si existe una cuenta con esta dirección, te hemos enviado un enlace para restablecer la contraseña."
}
```

Un enlace no válido, caducado o ya usado responde `400` con el error en `token`:

```json
{
  "code": "validation_error",
  "detail": "Los datos enviados no son válidos.",
  "errors": { "token": ["El enlace no es válido o ha caducado."] }
}
```

La contraseña nueva sigue las reglas del registro (errores en `password`). El enlace de
verificación caduca a los 3 días y deja de valer si cambia el correo; el de restablecimiento,
a la hora, y es de un solo uso. Como máximo se envía un correo de cada tipo por cuenta y
minuto, sin que cambie la respuesta.

### Sesión de la app nativa (Fase 7, 1.7.0)

Para la app Android e iOS ([ADR 0042](decisions/0042-sesion-en-la-app-nativa.md)). Son las
mismas cuentas y los mismos tokens que la web, con dos diferencias:

- El refresh token viaja **en el cuerpo**, nunca en una cookie. La app lo guarda en el llavero
  del dispositivo.
- No se exige `X-Requested-With`: sin credenciales que el navegador envíe solo, no hay CSRF.

| Método y ruta                        | Cuerpo                    | Respuesta                             |
| ------------------------------------ | ------------------------- | ------------------------------------- |
| `POST /api/v1/auth/native/register/` | El del registro web       | `201` con la sesión                   |
| `POST /api/v1/auth/native/login/`    | `{ "email", "password" }` | `200` con la sesión                   |
| `POST /api/v1/auth/native/refresh/`  | `{ "refresh" }`           | `200` con una sesión nueva (rotación) |
| `POST /api/v1/auth/native/logout/`   | `{ "refresh" }`           | `204`. Idempotente                    |

```json
{
  "access": "eyJ...",
  "access_expires_in": 600,
  "refresh": "eyJ...",
  "refresh_expires_in": 604800,
  "user": { "...": "el mismo objeto que /users/me/" }
}
```

- Las caducidades vienen en segundos.
- El registro y el inicio de sesión comparten el límite `auth` de la web.
- La renovación invalida el refresh token recibido. Presentar uno ya rotado cierra todas las
  sesiones del usuario ([ADR 0017](decisions/0017-deteccion-de-reutilizacion-de-refresh-tokens.md)).
- Un refresh token no válido responde `401`.

## Módulo anatómico (Fase 2)

Lectura **pública** (también para visitantes, ADR 0016). Solo se sirve contenido publicado:
los borradores y las revisiones en curso nunca aparecen (ADR 0012). Los textos se
devuelven en todos los idiomas (`{"es": ..., "en": ...}`; los nombres, también `la`). Los
datos de desarrollo llevan `"is_fictitious": true`.

| Método y ruta                                    | Contenido                                                                                                                   | Paginado |
| ------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------- | -------- |
| `GET /api/v1/anatomy/systems/`                   | Sistemas con `structure_count` (estructuras publicadas)                                                                     | No       |
| `GET /api/v1/anatomy/regions/`                   | Regiones con `parent`, `structure_count` y, desde 1.3.0, `total_structure_count` (con sus subregiones, sin repetir)         | No       |
| `GET /api/v1/anatomy/disciplines/`               | Disciplinas                                                                                                                 | No       |
| `GET /api/v1/anatomy/relationship-types/`        | Tipos de relación con inverso, categoría y `allowed_modalities`                                                             | No       |
| `GET /api/v1/anatomy/structures/`                | Listado de estructuras publicadas                                                                                           | Sí       |
| `GET /api/v1/anatomy/structures/{id}/`           | Ficha completa (nombres, textos, detalle, accidentes, variantes, citas, padres e hijos)                                     | —        |
| `GET /api/v1/anatomy/structures/{id}/relations/` | Relaciones vistas desde la estructura                                                                                       | Sí       |
| `GET /api/v1/anatomy/structures/{id}/assets/`    | Activos 3D aprobados con sus nodos verificados y su lateralidad                                                             | No       |
| `GET /api/v1/anatomy/assets/`                    | Activos aprobados (`?region=`, que desde 1.3.0 incluye las subregiones, `?layer=` y, desde 1.4.0, `?type=` y `?structure=`) | Sí       |
| `GET /api/v1/anatomy/assets/{id}/manifest/`      | Manifiesto del visor ([3D_ENGINE](3D_ENGINE.md#manifiestos)). Desde 1.2.0, cada nodo incluye `name` (`es`, `en`, `la`)      | —        |
| `GET /api/v1/anatomy/variants/`                  | Variantes publicadas (`?structure=`) con sus citas                                                                          | Sí       |
| `GET /api/v1/anatomy/terms/`                     | Glosario: nombres publicados (`?letter=`, `?language=`, `?type=`, `?search=`; 1.4.0)                                        | Sí       |
| `GET /api/v1/anatomy/terms/index/`               | Índice alfabético del glosario con el número de términos por letra (`?language=`; 1.4.0)                                    | No       |
| `POST /api/v1/anatomy/reports/`                  | Reporte de un error (requiere sesión; 20 por hora)                                                                          | —        |

### Filtros del listado de estructuras

| Parámetro  | Efecto                                                                                                                                                                                                                                                                    |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `search`   | Texto en cualquier nombre o sinónimo, en los tres idiomas; no distingue tildes ni mayúsculas; todas las palabras deben aparecer. Desde la Fase 4 tolera erratas en palabras de 4 letras o más y, sin `ordering`, ordena por relevancia ([DATABASE](DATABASE.md#búsqueda)) |
| `type`     | Tipo de estructura; admite varios (`?type=NERVE&type=MUSCLE`)                                                                                                                                                                                                             |
| `layer`    | Capa 3D                                                                                                                                                                                                                                                                   |
| `system`   | Código de sistema                                                                                                                                                                                                                                                         |
| `region`   | Código de región, **incluidas sus subregiones**                                                                                                                                                                                                                           |
| `parent`   | Hijos directos (UUID) en la jerarquía publicada                                                                                                                                                                                                                           |
| `code`     | Código exacto (`AL-000005`)                                                                                                                                                                                                                                               |
| `ordering` | `name_es` (por defecto; con `search`, el orden por defecto es la relevancia), `name_en` o `code` (con `-` delante para invertir)                                                                                                                                          |

Ejemplo (`GET /api/v1/anatomy/structures/?search=musculo`, datos ficticios; se muestra el
primero de los dos resultados):

```json
{
  "count": 2,
  "next": null,
  "previous": null,
  "results": [
    {
      "id": "…",
      "code": "AL-000039",
      "type": "MUSCLE",
      "layer": "MUSCLES",
      "precision_level": 1,
      "name": {
        "es": "[FICTICIO] Músculo de ejemplo A",
        "en": "[FICTITIOUS] Example muscle A",
        "la": "[FICTICIO] Musculus exempli A"
      },
      "systems": ["muscular"],
      "regions": ["arm"],
      "version": 1,
      "is_fictitious": true
    }
  ]
}
```

### Regiones con sus subregiones (1.3.0)

`structure_count` cuenta las estructuras publicadas cuya región es exactamente esa;
`total_structure_count` cuenta también las de todas sus subregiones, y una estructura que
está en varias subregiones cuenta una sola vez (consulta recursiva sobre el catálogo). El
atlas lo usa para no presentar como vacía una región que solo tiene contenido en sus
subregiones. Ejemplo con los datos ficticios:

```json
{
  "code": "upper-limb",
  "name": { "es": "Miembro superior", "en": "Upper limb", "la": "" },
  "description": { "es": "", "en": "" },
  "display_order": 11,
  "structure_count": 1,
  "parent": null,
  "total_structure_count": 12
}
```

Del mismo modo, `GET /api/v1/anatomy/assets/?region=upper-limb` devuelve los modelos del
miembro superior y de todas sus subregiones (el brazo, el antebrazo...).

### Revisión académica (1.5.0)

La ficha (`GET /api/v1/anatomy/structures/{id}/`), cada relación y cada actividad de
aprendizaje (listado y detalle) llevan el estado de la revisión académica de su versión
publicada ([ADR 0032](decisions/0032-revision-academica-progresiva.md)):

```json
"academic_review": { "status": "PENDING", "reviewed_at": null }
```

`status` vale `PENDING` (publicada sin revisar todavía), `APPROVED`, `CHANGES_REQUESTED`
(devuelta para corrección) o `NOT_APPLICABLE` (datos ficticios). `reviewed_at` es la fecha de
la última decisión sobre esa versión. Cada versión nueva vuelve a `PENDING`. La identidad del
revisor no se publica.

### Relaciones

Cada relación se guarda en un solo sentido y la API la muestra desde la estructura
consultada: `type` es el tipo canónico si sale de ella y el inverso si llega a ella
(`INNERVATED_BY`); `direction` vale `outgoing`, `incoming` o `symmetric`. Filtros: `type`,
`category` y `direction`. Solo aparecen relaciones con ambos extremos publicados.

```json
{
  "id": "…",
  "type": "INNERVATED_BY",
  "canonical_type": "INNERVATES",
  "direction": "incoming",
  "category": "FUNCTIONAL",
  "label": { "es": "inervado por", "en": "innervated by" },
  "related_structure": {
    "id": "…",
    "code": "AL-000006",
    "type": "NERVE",
    "name": { "es": "[FICTICIO] Nervio de ejemplo", "en": "[FICTITIOUS] Example nerve", "la": "" }
  },
  "modality": "MOTOR",
  "structure_landmark": null,
  "related_landmark": null,
  "context": { "region": null, "note": { "es": "", "en": "" } },
  "description": { "es": "", "en": "" },
  "citations": [
    {
      "source": {
        "citation": "Autoría Ficticia. [FICTICIO] Manual de ejemplo para desarrollo (2026)"
      },
      "scope": "",
      "locator": ""
    }
  ],
  "version": 1,
  "is_fictitious": true
}
```

### Reportes de errores

```json
{
  "target_type": "STRUCTURE",
  "target_id": "<uuid>",
  "category": "TERMINOLOGY",
  "message": "El sinónimo parece incorrecto."
}
```

Respuesta `201` con `id`, `category`, `message`, `status` (`OPEN`) y `created_at`. Solo se
admite contenido publicado (`400` en otro caso). Las categorías son `TERMINOLOGY`,
`CONTENT`, `RELATIONSHIP`, `REFERENCE`, `MODEL_3D` y `OTHER`.

## Aprendizaje (Fase 5)

Lectura **pública**, como el atlas: lecciones, recorridos guiados y disecciones guiadas
publicados ([ADR 0029](decisions/0029-contenido-de-aprendizaje-y-su-publicacion.md)). Solo se
sirven versiones publicadas, con la escena efectiva de cada paso
([ADR 0030](decisions/0030-escenas-de-los-pasos-y-guia-en-el-visor.md)).

| Método y ruta                                                                  | Contenido                                  | Paginado |
| ------------------------------------------------------------------------------ | ------------------------------------------ | -------- |
| `GET /api/v1/learning/items/`                                                  | Todas las actividades publicadas (resumen) | Sí       |
| `GET /api/v1/learning/lessons/`, `tours/`, `dissections/`                      | Las de un tipo (resumen)                   | Sí       |
| `GET /api/v1/learning/lessons/{slug}/`, `tours/{slug}/`, `dissections/{slug}/` | Detalle con objetivos, pasos y citas       | —        |
| `GET /api/v1/learning/cases/`, `GET /api/v1/learning/cases/{slug}/` (1.6.0)    | Casos clínicos: resumen y detalle          | Sí / —   |

Filtros de los listados: `?kind=` y `?level=` (repetibles), `?region=` (con sus subregiones),
`?structure=<uuid>` (como estructura clave o en algún paso) y `?search=` (título, resumen y
estructuras clave, sin tildes). Orden por título (`?ordering=` admite `title_es`,
`published_at` y `estimated_minutes`). Resumen (recorte de una respuesta real):

```json
{
  "id": "032a54fb-fd52-402c-87b2-06cf7e76fe40",
  "kind": "TOUR",
  "slug": "ficticio-recorrido-nervio",
  "version": 1,
  "title": {
    "es": "[FICTICIO] Recorrido de ejemplo del nervio",
    "en": "[FICTITIOUS] Example nerve tour"
  },
  "summary": {
    "es": "[FICTICIO] Sigue el nervio de ejemplo hasta los músculos y la piel que inerva.",
    "en": "..."
  },
  "level": "INTRODUCTORY",
  "estimated_minutes": 5,
  "region": { "code": "arm", "name": { "es": "Brazo", "en": "Arm" } },
  "asset": {
    "id": "366655f6-8ae8-481b-bc0b-8317661d0ff1",
    "title": "[FICTICIO] Modelo de ejemplo del brazo"
  },
  "structures": [
    {
      "id": "199426cd-...",
      "code": "AL-000055",
      "name": { "es": "[FICTICIO] Nervio de ejemplo", "en": "..." }
    }
  ],
  "step_count": 4,
  "is_fictitious": true,
  "published_at": "2026-12-13T20:12:57.548344Z"
}
```

El detalle añade `objectives` (`{ "es": [...], "en": [...] }`, solo en las lecciones),
`citations` (fuente y localizador) y `steps`. Cada paso tiene `title`, `body` y `scene`, y
según el tipo `image` (lección), `structure` (recorrido) o `remove` e `identify` (disección):

```json
{
  "title": { "es": "", "en": "" },
  "body": { "es": "[FICTICIO] Punto de partida del nervio de ejemplo.", "en": "" },
  "scene": { "view": "ANTERIOR", "focus": ["199426cd-..."], "select": ["199426cd-..."] },
  "structure": {
    "id": "199426cd-...",
    "code": "AL-000055",
    "name": { "es": "[FICTICIO] Nervio de ejemplo", "en": "..." }
  }
}
```

Las claves de la escena (`view`, `focus`, `select`, `hide`, `isolate`, `dissection_level` y
`labels`) son opcionales: las ausentes no cambian nada (ADR 0030).

**Casos clínicos (1.6.0, `kind` = `CASE`;
[ADR 0040](decisions/0040-laboratorio-de-evaluacion.md)).** No tienen pasos (`steps` está vacío
y `step_count` es el número de preguntas). El detalle añade `presentation` (la presentación
clínica, bilingüe) y `questions`, cada una con `prompt`, `options` (`id` de `a` a `e` y `text`) y
la `structure` de la que trata (o `null`). **No incluye la respuesta ni la explicación:** se
revelan al resolver el caso en el laboratorio de evaluación. En las demás actividades,
`presentation` es `null` y `questions` está vacío.

## Progreso (Fase 5)

Requiere sesión y cada usuario solo ve sus datos
([ADR 0031](decisions/0031-progreso-del-estudiante-y-privacidad.md)). `{tipo}` es `lessons`,
`tours` o `dissections`.

| Método y ruta                                              | Uso                                                                           |
| ---------------------------------------------------------- | ----------------------------------------------------------------------------- |
| `GET /api/v1/progress/dashboard/`                          | Resumen: en curso, totales por tipo, estructuras, recientes y recomendaciones |
| `GET /api/v1/progress/activities/`                         | Historial paginado, de lo más reciente a lo más antiguo                       |
| `GET /api/v1/progress/structures/`                         | Estructuras por nivel (`?level=SEEN\|STUDIED\|MASTERED`), paginado            |
| `GET /api/v1/progress/activities/{tipo}/{slug}/`           | Progreso en una actividad (`NOT_STARTED` si no la ha empezado)                |
| `PUT /api/v1/progress/activities/{tipo}/{slug}/`           | `{ "position": n }`: paso actual (desde 0), que queda como visto              |
| `DELETE /api/v1/progress/activities/{tipo}/{slug}/`        | Volver a empezar (conserva cuántas veces se completó)                         |
| `POST /api/v1/progress/activities/{tipo}/{slug}/complete/` | Completar; las estructuras clave pasan a «estudiadas». Idempotente            |

Progreso en una actividad (`item` es el resumen de la actividad, o `null` si se retiró):

```json
{
  "item": { "...": "..." },
  "status": "IN_PROGRESS",
  "position": 1,
  "completed_steps": [1],
  "step_count": 4,
  "completion_count": 0,
  "item_version": 1,
  "outdated": false,
  "started_at": "2026-12-13T20:17:53.294578Z",
  "completed_at": null,
  "last_activity_at": "2026-12-13T20:17:53.294578Z"
}
```

Un paso que no existe responde `400` con el error en `position`. El resumen
(`/progress/dashboard/`) tiene `continue` (hasta 5 en curso), `totals` por tipo
(`available`, `in_progress`, `completed`), `structures` (`seen`, `studied` y, desde 1.6.0,
`mastered`), `recent` (hasta 5 completadas) y `recommendations`, cada una con su `item` y su
motivo (`SAME_REGION`, `RELATED_STRUCTURES` o `NEW`).

Desde 1.6.0 cada estructura de `/progress/structures/` añade lo del laboratorio de evaluación:
`times_assessed`, `times_correct`, `correct_streak` (respuestas correctas seguidas),
`last_assessed_at` y `mastered_at`. Una estructura pasa a `MASTERED` con tres respuestas correctas
seguidas y vuelve a su nivel anterior con un fallo (ADR 0040).

### Sincronización del progreso hecho sin conexión (Fase 7, 1.7.0)

`POST /api/v1/progress/sync/` (requiere sesión). La app envía en lotes los pasos vistos y las
actividades completadas sin conexión
([ADR 0043](decisions/0043-contenido-sin-conexion-y-sincronizacion.md)):

```json
{
  "events": [
    {
      "id": "7b1e…",
      "type": "STEP",
      "kind": "TOUR",
      "slug": "ficticio-recorrido-nervio",
      "version": 1,
      "position": 2,
      "occurred_at": "2026-12-21T10:05:00Z"
    },
    {
      "id": "9c2f…",
      "type": "COMPLETE",
      "kind": "TOUR",
      "slug": "ficticio-recorrido-nervio",
      "occurred_at": "2026-12-21T10:07:00Z"
    }
  ]
}
```

**Eventos**

- Hasta 200 por petición.
- `kind`: `LESSON`, `TOUR` o `DISSECTION`.
- `version` y `position` son obligatorios en `STEP`.
- Se aplican en el orden de `occurred_at`, con esa fecha.

**Resultados**

La respuesta da el resultado de cada evento, en el orden recibido:

```json
{
  "results": [
    { "id": "7b1e…", "status": "APPLIED", "reason": null, "previous": null },
    { "id": "9c2f…", "status": "REJECTED", "reason": "not_published", "previous": null }
  ]
}
```

- `APPLIED`: se aplicó.
- `DUPLICATE`: ese identificador ya se había recibido.
  - `previous` da el resultado de entonces y, si se rechazó, `reason` da su motivo: la app
    pudo perder la primera respuesta.
  - La petición es **idempotente**: reenviar un lote no aplica nada dos veces.
- `REJECTED`, con uno de estos motivos:
  - `not_published`: la actividad se retiró;
  - `stale_version`: un paso de otra versión;
  - `step_out_of_range`;
  - `future`: más de 5 minutos por delante del servidor;
  - `too_old`: más de 30 días.

Completar una actividad se acepta aunque haya cambiado de versión. El progreso nunca retrocede:
`last_activity_at` y el visto de las estructuras conservan la fecha más reciente.

## Contenido sin conexión (Fase 7, 1.7.0)

Lectura pública, como el atlas
([ADR 0043](decisions/0043-contenido-sin-conexion-y-sincronizacion.md)). Hay un paquete por
modelo 3D aprobado: el modelo, su manifiesto, las fichas de sus estructuras con sus relaciones,
los catálogos y sus actividades publicadas.

| Método y ruta                             | Uso                                                                                         |
| ----------------------------------------- | ------------------------------------------------------------------------------------------- |
| `GET /api/v1/offline/packs/`              | Paquetes disponibles                                                                        |
| `GET /api/v1/offline/packs/{id}/`         | Descriptor de un paquete (`id` es el del modelo 3D)                                         |
| `GET /api/v1/offline/packs/{id}/content/` | Contenido en JSON comprimido con gzip; `ETag` y `X-Content-SHA256` llevan `content_version` |

**Descriptor**

- `asset_version`.
- `content_version`: el SHA-256 del JSON canónico del contenido.
- `content_bytes` (sin comprimir).
- `structures` y `activities` (cuántas hay).
- `format_version`: hoy, `1`.
- `files`: los del modelo, por nivel de detalle, con URL, tamaño y SHA-256.
- `provenance`.

**Contenido**

- Con `If-None-Match` igual a la versión responde `304` (comparación débil: gzip marca el ETag
  como `W/`).
- La versión se calcula una vez por estado de publicación y se guarda 10 minutos en la caché.
- El contenido FICTICIO solo se ofrece donde la web lo muestra.

## Laboratorio de evaluación (Fase 6, 1.6.0)

[ADR 0040](decisions/0040-laboratorio-de-evaluacion.md). Las evaluaciones publicadas son de
lectura pública; los intentos, las respuestas y las estadísticas requieren sesión, cada usuario
solo ve los suyos (un intento ajeno responde `404`) y guardar respuestas exige el correo
confirmado cuando el registro está abierto.

| Método y ruta                                                    | Uso                                                               |
| ---------------------------------------------------------------- | ----------------------------------------------------------------- |
| `GET /api/v1/assessments/`, `GET /api/v1/assessments/{slug}/`    | Evaluaciones publicadas (configuración, sin preguntas)            |
| `GET /api/v1/assessments/attempts/`                              | Historial de intentos del usuario, paginado                       |
| `POST /api/v1/assessments/attempts/`                             | Empezar: `assessment`, `practice` o `case` (uno solo)             |
| `GET /api/v1/assessments/attempts/{id}/`                         | Intento con sus preguntas (cierra el examen si venció el plazo)   |
| `POST /api/v1/assessments/attempts/{id}/items/{position}/open/`  | Mostrar una pregunta: empieza a contar el tiempo de la estación   |
| `PUT /api/v1/assessments/attempts/{id}/items/{position}/answer/` | Contestar: `option`, `structure_id` o `text` según el tipo        |
| `POST /api/v1/assessments/attempts/{id}/finish/`                 | Terminar (idempotente): puntuación y corrección de todas          |
| `GET /api/v1/assessments/statistics/`                            | Aciertos por tipo, sistema y región, errores frecuentes y dominio |

Práctica libre (`practice`): `kinds` (`SYSTEM`, `REGION`, `RELATION`, `IDENTIFY_3D`,
`SPOTTER`), `system_codes`, `region_codes` (con sus subregiones), `asset` (modelo 3D aprobado,
obligatorio para `IDENTIFY_3D` y `SPOTTER`), `question_count` (1-50), `mode` (`PRACTICE` o
`EXAM`), `time_limit_minutes` (1-180), `station_seconds` (10-600, spotter) y `fictitious` (solo
donde se admiten datos ficticios; con un modelo, lo decide el modelo):

```json
{
  "practice": {
    "kinds": ["SYSTEM", "RELATION", "SPOTTER"],
    "region_codes": ["upper-limb"],
    "asset": "85d6a080-a6a4-402a-98d5-dbd1c4d9b2d0",
    "question_count": 10,
    "mode": "EXAM",
    "time_limit_minutes": 15
  }
}
```

Las preguntas se generan desde el contenido publicado y se congelan en el intento. Cada pregunta
tiene `position`, `kind`, `prompt`, `options` (opción múltiple), `highlight` (spotter: las
estructuras que resalta el visor), `academic_status`, `station_seconds`, `opened_at`, la
respuesta guardada (`answer`, `answered_at`) y `feedback`, que es `null` hasta contestar en
práctica o hasta terminar en examen. **La clave de corrección no sale nunca del servidor.**
Recorte de una pregunta corregida (datos reales del entorno de desarrollo):

```json
{
  "position": 2,
  "kind": "RELATION",
  "prompt": {
    "es": "¿Qué nervio inerva «Lengua»?",
    "en": "Which nerve innervates “Tongue”?"
  },
  "options": [
    { "id": "a", "label": { "es": "Nervio lingual", "en": "Lingual nerve" } },
    { "id": "b", "label": { "es": "Nervio subescapular inferior", "en": "..." } }
  ],
  "academic_status": "PENDING",
  "answer": { "option": "a" },
  "feedback": {
    "is_correct": true,
    "correct_options": ["a"],
    "structures": [{ "id": "...", "code": "AL-...", "name": { "es": "Lengua", "en": "Tongue" } }],
    "accepted_names": null,
    "explanation": { "es": "Relación publicada: «Nervio lingual» inerva «Lengua».", "en": "..." },
    "sources": [
      {
        "title": "Foundational Model of Anatomy (FMA)",
        "locator": "FMA 5.1.0 · FMA... nerve_supply FMA...",
        "url": "..."
      }
    ]
  }
}
```

El intento lleva `mode`, `status` (`IN_PROGRESS`, `FINISHED` o `EXPIRED`), `assessment` o `case`
(con su `presentation`), `asset`, `settings`, `question_count`, `answered_count`,
`correct_count` (`null` en un examen en curso), `score_percent`, `passing_percent`, `passed`,
`started_at`, `deadline` y `finished_at`. Errores propios: `400` con el código
`not_enough_content` si no hay datos para generar preguntas con esos ajustes; `409` con
`attempt_closed` (el intento terminó o venció), `already_answered` (en práctica la respuesta es
definitiva) o `station_closed` (se acabó el tiempo de la estación). El servidor admite unos
segundos de margen para la red en el plazo y en las estaciones.

Estadísticas: `attempts` (`in_progress`, `finished`, `expired`), `answered`, `correct`,
`accuracy_percent`, `by_kind`, `by_system`, `by_region` (respuestas y aciertos de cada uno),
`frequent_errors` (hasta 10 estructuras, con el número de errores y el último), `mastery`
(`seen`, `studied`, `mastered`) y `recent` (los últimos 5 intentos terminados). Cuentan las
respuestas de práctica y las de los exámenes terminados.

## Biblioteca: glosario, imágenes y bibliografía (Fase 5)

Lectura pública. El glosario son los nombres publicados de las estructuras en los tres
idiomas; la inicial de cada término ignora tildes y marcas como «[FICTICIO]» (`#` para lo que
no empieza por una letra):

```json
{
  "text": "[FICTICIO] Nervio de ejemplo",
  "language": "es",
  "type": "PREFERRED",
  "structure": {
    "id": "199426cd-...",
    "code": "AL-000055",
    "name": { "es": "[FICTICIO] Nervio de ejemplo", "en": "..." }
  },
  "is_fictitious": true
}
```

Las imágenes son activos aprobados de tipo `IMAGE` (`GET /api/v1/anatomy/assets/?type=IMAGE`,
con `?structure=` para las de una estructura). Desde 1.4.0 todo activo lleva `alt_text` y
`caption` (`{ "es", "en" }`). El manifiesto del visor y `GET /structures/{id}/assets/` solo
sirven modelos 3D (`MODEL_3D`).

| Método y ruta                          | Contenido                                                                                                         | Paginado |
| -------------------------------------- | ----------------------------------------------------------------------------------------------------------------- | -------- |
| `GET /api/v1/references/sources/`      | Fuentes citadas por contenido publicado, con cuántas estructuras, relaciones y actividades las citan (`?search=`) | Sí       |
| `GET /api/v1/references/sources/{id}/` | Lo mismo y `cited_by`: las estructuras y actividades que la citan                                                 | —        |

```json
{
  "id": "68c77d2a-1213-4e42-8d32-e0e2527b2d53",
  "type": "BOOK",
  "citation": "Autoría Ficticia. [FICTICIO] Manual de ejemplo para desarrollo (2026)",
  "title": "[FICTICIO] Manual de ejemplo para desarrollo",
  "authors": "Autoría Ficticia",
  "year": 2026,
  "doi": "",
  "pmid": "",
  "isbn": "",
  "url": "https://example.com/manual-ficticio",
  "is_fictitious": true,
  "structure_count": 12,
  "relationship_count": 20,
  "activity_count": 4
}
```

## Plataforma universitaria (Fase 8, 1.8.0)

Instituciones, membresías e invitaciones ([ADR 0045](decisions/0045-instituciones-membresias-e-invitaciones.md)),
cursos, grupos, módulos y evaluaciones del curso
([ADR 0046](decisions/0046-cursos-grupos-y-evaluaciones-institucionales.md)) y datos de
estudiantes minimizados ([ADR 0047](decisions/0047-datos-de-estudiantes-en-las-instituciones.md)).
Todo requiere sesión. **La autorización la decide el backend** en cada petición
(`apps/institutions/access.py`): la web solo oculta lo que el backend ya prohíbe. Un curso o una
institución que la persona no puede ver responde `404`; una acción que su rol no permite, `403`.

**Instituciones** (las crea la administración del sistema en la administración de Django)

| Método y ruta                                                    | Quién                               | Uso                                                                           |
| ---------------------------------------------------------------- | ----------------------------------- | ----------------------------------------------------------------------------- |
| `GET /api/v1/institutions/`                                      | Miembros                            | Mis instituciones, con `my_roles`                                             |
| `GET /api/v1/institutions/{id}/`                                 | Miembros                            | Una institución                                                               |
| `GET /api/v1/institutions/{id}/members/`                         | Administración institucional        | Miembros con sus roles, paginada; filtros `role` y `search` (nombre o correo) |
| `PATCH /api/v1/institutions/{id}/members/{user_id}/`             | Administración institucional        | Cambiar los roles (`roles`); no se puede dejar sin administración             |
| `DELETE /api/v1/institutions/{id}/members/{user_id}/`            | Administración institucional        | Quitar de la institución y de todos sus cursos                                |
| `GET /api/v1/institutions/{id}/teachers/`                        | Docentes y administración           | Docentes, para elegir el profesorado de un curso                              |
| `GET`, `POST /api/v1/institutions/{id}/invitations/`             | Administración institucional        | Invitaciones enviadas; invitar (`email`, `role`); 60 por hora                 |
| `DELETE /api/v1/institutions/{id}/invitations/{invitation_id}/`  | Administración institucional        | Anular una invitación pendiente                                               |
| `GET`, `POST /api/v1/institutions/{id}/courses/`                 | Docentes y administración           | Cursos de la institución; crear uno (empieza como borrador)                   |
| `GET /api/v1/institutions/{id}/statistics/`                      | Administración institucional        | Cifras agregadas: miembros, cursos, estudiantes activos y por curso           |
| `GET /api/v1/institutions/invitations/`                          | Cualquiera con el correo verificado | Mis invitaciones pendientes                                                   |
| `POST /api/v1/institutions/invitations/{invitation_id}/accept/`  | La persona invitada                 | Aceptar; solo con una sesión del correo invitado, ya verificado               |
| `POST /api/v1/institutions/invitations/{invitation_id}/decline/` | La persona invitada                 | Rechazar                                                                      |

Una invitación caduca a los 14 días y no lleva token: el correo enlaza con `/app/invitations` y
se acepta con la sesión de ese correo (`email_not_verified`, `invitation_closed`).

**Cursos**

| Método y ruta                                              | Quién                                | Uso                                                                                                   |
| ---------------------------------------------------------- | ------------------------------------ | ----------------------------------------------------------------------------------------------------- |
| `GET /api/v1/courses/`                                     | Sesión                               | Mis cursos (estudiante o docente), con recuentos                                                      |
| `POST /api/v1/courses/join/`                               | Sesión                               | Entrar con el código (`code`); 20 por hora; idempotente                                               |
| `GET`, `PATCH /api/v1/courses/{id}/`                       | Ver: participantes; editar: docentes | Detalle con módulos y elementos; editar título, código, periodo, descripción, estado y `join_enabled` |
| `POST /api/v1/courses/{id}/join-code/`                     | Docentes                             | Código nuevo (el anterior deja de valer)                                                              |
| `POST /api/v1/courses/{id}/leave/`                         | Estudiantes                          | Salir del curso                                                                                       |
| `POST /api/v1/courses/{id}/teachers/`                      | Docentes                             | Añadir un docente de la institución (`user`)                                                          |
| `DELETE /api/v1/courses/{id}/teachers/{user_id}/`          | Docentes                             | Quitar un docente (no el último)                                                                      |
| `GET /api/v1/courses/{id}/students/`                       | Docentes                             | Estudiantes, filtro `group`                                                                           |
| `PATCH`, `DELETE /api/v1/courses/{id}/students/{user_id}/` | Docentes                             | Cambiar su grupo (`group`, o `null`); quitarlo del curso                                              |
| `POST`, `PATCH`, `DELETE /api/v1/courses/{id}/groups/…`    | Docentes                             | Grupos del curso (`name` único en el curso)                                                           |
| `POST`, `PATCH`, `DELETE /api/v1/courses/{id}/modules/…`   | Docentes                             | Módulos (`title`, `description`, `position`)                                                          |
| `POST`, `PATCH`, `DELETE /api/v1/courses/{id}/items/…`     | Docentes                             | Elementos: actividad publicada o evaluación del curso                                                 |
| `POST /api/v1/courses/{id}/items/{item_id}/attempts/`      | Estudiantes                          | Empezar (o retomar) un intento de una evaluación del curso                                            |
| `GET /api/v1/courses/{id}/progress/`                       | Estudiantes                          | Mi avance en cada elemento                                                                            |
| `GET /api/v1/courses/{id}/gradebook/`, `…/gradebook.csv`   | Docentes                             | Calificaciones (estudiantes por elementos) y su exportación CSV; filtro `group`                       |
| `GET /api/v1/courses/{id}/statistics/`                     | Docentes                             | Por elemento, por tipo de pregunta, sistema y región, y errores frecuentes                            |

La administración institucional gestiona los cursos de su institución como el profesorado
(sección 12 del documento maestro). Un estudiante solo ve los cursos activos o archivados y,
dentro, los elementos de su grupo (un elemento sin grupos es para todo el curso).

Un **elemento** (`kind`) es `ACTIVITY` (`activity_kind` y `activity_slug` de una actividad
publicada; un curso FICTICIO solo admite actividades FICTICIAS) o `ASSESSMENT` (`assessment`:
la configuración de la práctica libre más `title`, `description` y `passing_percent`). Campos
comunes: `notes`, `available_from`, `due_at`, `max_attempts` (1-20, evaluaciones),
`results_visibility` (`IMMEDIATE`, o `AFTER_CLOSE` en exámenes con fecha de entrega) y `groups`.
Con intentos ya hechos no se cambian las preguntas de la evaluación (`has_attempts`).

Errores propios, en el formato común: `invalid_code` (campo `code`), `joining_closed`,
`email_domain`, `email_not_verified`, `not_enrolled`, `course_not_active`, `not_for_your_group`,
`not_open_yet`, `closed`, `no_attempts_left`, `last_teacher`, `last_admin`, `has_attempts` y
`not_enough_content`.

En las evaluaciones con resultados al cerrar el plazo, el intento terminado trae
`score_percent`, `correct_count` y la corrección vacíos hasta `results_available_at`; la tarea
periódica `assessments.release-results` (cada 10 minutos) aplica entonces el dominio de las
estructuras. `assessment.course` (`id`, `title`) indica el curso de una evaluación del curso; en
las evaluaciones públicas es `null`.

**Calificaciones**: una fila por estudiante y una celda por elemento (`null` si el elemento no
es para su grupo): avance de la actividad (`status`, `position`, `step_count`, `late`) o intentos
de la evaluación (`attempts`, `best_score`, `passed`, `in_progress_attempt`). No hay nota final
ponderada. El CSV (UTF-8 con BOM, separado por comas) lleva los encabezados en el idioma de
la petición.

## Planes, suscripciones y pagos (Fase 9, 1.9.0)

Planes y permisos premium ([ADR 0048](decisions/0048-planes-y-permisos-premium.md)),
suscripciones y pagos con un proveedor por adaptador
([ADR 0049](decisions/0049-suscripciones-y-pagos.md)) y licencias institucionales
([ADR 0050](decisions/0050-licencias-institucionales.md)). **El backend decide** qué recibe
cada persona (`apps/subscriptions/entitlements.py`, la única fuente de verdad del plan): la web
y la app solo reflejan lo que reciben. **No hay precios** (sección 13 del documento maestro:
`price` es siempre `null`) **ni datos de tarjetas**: el pago lo hace la página del proveedor y
la API solo guarda referencias (cliente, suscripción, sesión de pago) y los eventos firmados.

| Método y ruta                                                    | Quién                  | Uso                                                                             |
| ---------------------------------------------------------------- | ---------------------- | ------------------------------------------------------------------------------- |
| `GET /api/v1/billing/plans/`                                     | Cualquiera             | Planes (`FREE`, `PLUS`, `INSTITUTION`) con sus funciones y el estado del cobro  |
| `GET /api/v1/billing/me/`                                        | Sesión                 | Mi plan: `plan`, `source`, `features`, `subscription`, `institutions`           |
| `POST /api/v1/billing/checkout/`                                 | Sesión                 | Empezar el pago de Plus (`plan`); devuelve la sesión con la `url` del proveedor |
| `POST /api/v1/billing/subscription/cancel/`                      | Sesión                 | Cancelar al final del periodo pagado; devuelve «Mi plan»                        |
| `POST /api/v1/billing/subscription/resume/`                      | Sesión                 | Deshacer la cancelación; devuelve «Mi plan»                                     |
| `POST /api/v1/billing/webhooks/{provider}/`                      | El proveedor (firmado) | Eventos del proveedor: sin sesión ni CSRF, con firma HMAC obligatoria           |
| `GET /api/v1/billing/simulated/checkout/{session_id}/`           | La persona que pagará  | Pago del proveedor SIMULADO (solo desarrollo y pruebas)                         |
| `POST /api/v1/billing/simulated/checkout/{session_id}/complete/` | La persona que pagará  | Resultado simulado (`outcome`: `paid`, `declined` o `canceled`)                 |

**Planes.** Cada plan trae `audience` (`INDIVIDUAL` o `INSTITUTION`), `self_service` (se
contrata en la web; Institution es por contrato), `purchasable` (ahora mismo se puede pagar) y
`features` (`code` y `available`: `false` es «próximamente» y no bloquea nada todavía: disección
avanzada, herramientas avanzadas, tutor ampliado y descargas ampliadas). `billing` dice si el
cobro está activado (`enabled`), con qué proveedor y si es el simulado (`simulated`).

**Mi plan.** `source` dice de dónde viene Plus: `SUBSCRIPTION` (suscripción pagada),
`MANUAL` (concedido en la administración), `INSTITUTION` (licencia vigente de una institución
de la que es miembro, con `includes_plus`; `institutions` las lista), `STAFF` (personal de la
plataforma: administración del sistema, edición y revisión académica) o `NONE` (Free).
`subscription` trae `status` (`TRIALING`, `ACTIVE`, `PAST_DUE`, `CANCELED`, `EXPIRED`),
`current_period_end`, `cancel_at_period_end` y `access_until` (con un cobro fallido, el final
del periodo más 7 días de gracia).

**Qué cambia con Plus** (sin Plus, en el formato común de errores):

| Dónde                                           | Sin Plus                                                                                           |
| ----------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `GET /api/v1/learning/…` (listas y detalle)     | Las actividades con `access: "PLUS"` llegan con `locked: true` y sin pasos, preguntas ni objetivos |
| `PUT`, `DELETE`, `…/complete/` del progreso     | `403 plus_required`                                                                                |
| `POST /api/v1/progress/sync/`                   | El evento de una actividad Plus se rechaza con el motivo `plus_required`                           |
| `POST /api/v1/assessments/attempts/` con `case` | `403 plus_required` si el caso es Plus                                                             |
| `GET /api/v1/assessments/statistics/`           | `advanced_locked: true` y vacíos `by_system`, `by_region` y `frequent_errors`                      |
| `GET /api/v1/offline/packs/…`                   | Los paquetes son públicos: sus actividades Plus son siempre la muestra                             |

El contenido anatómico fundamental (atlas, fichas, modelos 3D, búsqueda, cuestionarios y
progreso básico) nunca se bloquea: una actividad Plus muestra igualmente su título, su resumen,
su nivel y sus estructuras clave, cuyas fichas son gratuitas.

**Pago.** `POST /checkout/` (20 por hora) crea una sesión de pago (`OPEN`, caduca a los 60
minutos y anula las anteriores abiertas) y devuelve la `url` de la página del proveedor; al
volver, la web lleva a `/app/subscription?pago=ok` o a `/plans?pago=cancelado`. **El plan solo
cambia con el evento firmado del proveedor** (`/webhooks/{provider}/`), nunca con la vuelta del
navegador. Los eventos son idempotentes (`provider` + `event_id`), se ignoran los anteriores al
último aplicado y se registran (`billing_events`). La firma del simulado es la cabecera
`X-Simulated-Signature: t=<segundos>,v1=<HMAC-SHA256 de "t.cuerpo">`, con 5 minutos de
tolerancia; un proveedor real usará su propio esquema en su adaptador. Una firma o un cuerpo no
válidos responden `400 invalid_event`; un proveedor desconocido, `404`.

El proveedor **simulado** existe solo en desarrollo y pruebas (`BILLING_SIMULATED_ALLOWED`):
producción se niega a arrancar con él. Su página (`/billing/simulated/{id}` en la web) no cobra
ni pide datos de pago: firma el evento del resultado elegido y lo procesa como un webhook.

Errores propios: `invalid_plan` (400), `billing_unavailable` (503: cobro desactivado o sin
proveedor), `already_subscribed` (409), `no_subscription` y `manual_subscription` (409: un Plus
concedido no se cancela desde aquí), `checkout_closed` (409), `invalid_outcome` (400),
`invalid_event` (400) y `plus_required` (403).

**Licencias institucionales.** Las registra la administración del sistema en la
administración de Django (`InstitutionLicense`: fechas, plazas de estudiantes y docentes,
`includes_plus`, referencia del contrato y suspensión). En la API:

- `GET /api/v1/institutions/{id}/` añade `licensed` y, para la administración institucional,
  el profesorado y la administración del sistema, `license` (`starts_on`, `ends_on`,
  `max_students`, `max_teachers`, `students`, `teachers`, `includes_plus`).
- `GET /api/v1/courses/{id}/` añade `licensed`.
- **Sin licencia vigente, la institución queda en solo lectura**: se ve todo y se puede limpiar
  (quitar estudiantes, salir), pero crear o avanzar (invitar, crear o editar cursos, grupos,
  módulos y elementos, cambiar roles, entrar con código, empezar intentos del curso) responde
  `403 license_required`.
- Sin plazas libres, entrar con el código, aceptar una invitación o dar un rol responde
  `409 seats_exhausted`.
- `GET /api/v1/institutions/{id}/report.csv` (administración institucional): informe agregado
  por curso (curso, estado, estudiantes, docentes, porcentaje completado y nota media), sin
  datos individuales, en el idioma de la petición (UTF-8 con BOM).

## Endpoints previstos

Ninguno de las fases 1 a 9: desde la Fase 8 están también los de instituciones y cursos
(`/institutions/` y `/courses/`; los cursos no cuelgan de `/learning/` porque son institucionales)
y desde la Fase 9 los de planes y pagos (`/billing/`).

Todos los endpoints anatómicos de la sección 11 del documento maestro están implementados,
desde la Fase 5 también los de lecciones y progreso, y desde la Fase 6 los de evaluaciones: los
previstos `GET /assessments/quizzes/` y `POST /assessments/attempts/{id}/submit/` son
`GET /assessments/` y `POST /assessments/attempts/{id}/finish/`, y los casos clínicos
(`GET /clinical/cases/`) son actividades de aprendizaje (`/learning/cases/`) que se resuelven
como intentos (ADR 0040). El documento maestro situaba
`GET /learning/courses/` en la Fase 5, pero los cursos son institucionales: llegan en la Fase 8,
con las instituciones, como `/courses/`.
La edición de contenido se hace en la herramienta editorial (ADR 0011). Una API de
escritura para editores se especificará cuando exista un editor web.

## Cliente TypeScript

`@anatomy-lab/api-client` exporta los tipos generados (`paths`, `components`), alias como
`User`, `AuthSession` y `Health`, `createApiClient()` (basado en `openapi-fetch`), `ApiError`
y `CSRF_GUARD_HEADERS`. Ejemplo:

```ts
import { createApiClient, toApiError } from '@anatomy-lab/api-client';

const api = createApiClient({ baseUrl: '' });
const { data, error, response } = await api.GET('/api/v1/health/');
if (!data) throw toApiError(response.status, error);
```

La web añade encima el token y la renovación automática (`apps/web/src/services/`). La app
móvil usa el mismo cliente con los endpoints nativos de sesión y su propio middleware de token
(`apps/mobile/src/services/`).

## Regenerar el contrato

Cada cambio en vistas o serializadores exige regenerar el esquema y los tipos. La CI falla
si el esquema del repositorio no coincide con el que genera el código.

```bash
# 1) Esquema OpenAPI (con el stack de Docker en marcha)
docker compose exec backend python manage.py spectacular --validate --fail-on-warn --file /openapi/schema.yaml

# 1-bis) En modo híbrido, desde apps/backend con el entorno virtual activo
python manage.py spectacular --validate --fail-on-warn --file ../../packages/api-client/openapi/schema.yaml

# 2) Tipos TypeScript
pnpm api:generate
```

Después, ejecuta `pnpm typecheck` para detectar los clientes afectados por el cambio.
