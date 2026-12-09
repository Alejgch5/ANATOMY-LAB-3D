# Especificación de la API

> API REST de ANATOMY LAB 3D, versión del contrato **1.3.0** (1.0.0 en la Fase 1; la Fase 2
> añade el módulo anatómico, la Fase 3 el nombre de la estructura en cada nodo del
> manifiesto y la Fase 4 el recuento de regiones con sus subregiones y el filtro de activos
> por región con subregiones, sin cambios incompatibles). La fuente de verdad es el
> esquema OpenAPI que genera el backend: `packages/api-client/openapi/schema.yaml`. Este
> documento explica las convenciones y resume los endpoints. Los ejemplos son respuestas
> reales del entorno de desarrollo con datos ficticios.

## Convenciones

| Aspecto                   | Convención                                                                                                                               |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Prefijo y versión         | `/api/v1/`. Un cambio incompatible exige `/api/v2/`; los compatibles suben la versión menor del contrato                                 |
| Formato                   | JSON (UTF-8) en peticiones y respuestas; nombres de campo en `snake_case`                                                                |
| Autenticación             | `Authorization: Bearer <access token>` (JWT, 10 minutos). El refresh token viaja en la cookie `httpOnly` `alab_refresh`                  |
| Protección CSRF           | Los endpoints de `/api/v1/auth/` exigen `X-Requested-With: XMLHttpRequest`                                                               |
| Permisos                  | Por defecto, autenticación obligatoria; los endpoints públicos lo declaran. Los permisos por rol se comprueban en el backend             |
| Idioma                    | `Accept-Language: es` (por defecto) o `en` para los mensajes de `detail` y `errors`                                                      |
| Fechas                    | ISO 8601 en UTC (`2026-12-08T03:09:57.642466Z`)                                                                                          |
| Identificadores           | UUID para los recursos expuestos                                                                                                         |
| Paginación                | `?page=N&page_size=M` (20 por defecto, máximo 100). Respuesta `{count, next, previous, results}`                                         |
| Filtros                   | `django-filter` por campo, `?search=` y `?ordering=` en los listados que lo declaren                                                     |
| Límites                   | Anónimos 120/min, autenticados 600/min, endpoints de inicio de sesión y registro 10/min (`429` con cabecera `Retry-After`)               |
| Documentación interactiva | `/api/v1/docs/` (Swagger UI) y `/api/v1/schema/`, solo si `API_DOCS_ENABLED=true` (por defecto en desarrollo; desactivada en producción) |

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
```

```json
{
  "access": "eyJ...",
  "access_expires_in": 600,
  "user": {
    "id": "b2c4a9cb-167b-4eee-ad41-99a387e26e8b",
    "email": "doc.1796699397@example.com",
    "first_name": "Ana",
    "last_name": "Ficticia",
    "roles": ["STUDENT"],
    "date_joined": "2026-12-08T03:09:57.642466Z"
  }
}
```

Errores: `400` (datos no válidos, contraseña débil o correo ya registrado), `403`, `429`.
La contraseña necesita al menos 10 caracteres, no puede ser común, solo numérica ni
parecida al correo o al nombre. En producción la cookie lleva además `Secure`.

### `POST /api/v1/auth/login/`

Cuerpo `{ "email", "password" }`. Respuesta `200` con el mismo formato que el registro y
la cookie. Errores: `400`, `401 invalid_credentials`, `403`, `429`.

### `POST /api/v1/auth/refresh/`

Sin cuerpo. Usa la cookie, la invalida (rotación con lista negra) y devuelve un access token
nuevo y otra cookie. Si la cookie falta o no es válida responde `401` y la borra. Un
visitante sin sesión recibe este `401` al cargar la web: es el comportamiento esperado.

### `POST /api/v1/auth/logout/`

Sin cuerpo. Invalida el refresh token de la cookie y la borra. Idempotente: `204` también
sin sesión. Error: `403` sin la cabecera.

### `GET /api/v1/users/me/`

Requiere `Authorization: Bearer`. Devuelve el usuario autenticado (mismo objeto `user` que
el registro). Error: `401`.

## Módulo anatómico (Fase 2)

Lectura **pública** (también para visitantes, ADR 0016). Solo se sirve contenido publicado:
los borradores y las revisiones en curso nunca aparecen (ADR 0012). Los textos se
devuelven en todos los idiomas (`{"es": ..., "en": ...}`; los nombres, también `la`). Los
datos de desarrollo llevan `"is_fictitious": true`.

| Método y ruta                                    | Contenido                                                                                                              | Paginado |
| ------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------- | -------- |
| `GET /api/v1/anatomy/systems/`                   | Sistemas con `structure_count` (estructuras publicadas)                                                                | No       |
| `GET /api/v1/anatomy/regions/`                   | Regiones con `parent`, `structure_count` y, desde 1.3.0, `total_structure_count` (con sus subregiones, sin repetir)    | No       |
| `GET /api/v1/anatomy/disciplines/`               | Disciplinas                                                                                                            | No       |
| `GET /api/v1/anatomy/relationship-types/`        | Tipos de relación con inverso, categoría y `allowed_modalities`                                                        | No       |
| `GET /api/v1/anatomy/structures/`                | Listado de estructuras publicadas                                                                                      | Sí       |
| `GET /api/v1/anatomy/structures/{id}/`           | Ficha completa (nombres, textos, detalle, accidentes, variantes, citas, padres e hijos)                                | —        |
| `GET /api/v1/anatomy/structures/{id}/relations/` | Relaciones vistas desde la estructura                                                                                  | Sí       |
| `GET /api/v1/anatomy/structures/{id}/assets/`    | Activos 3D aprobados con sus nodos verificados y su lateralidad                                                        | No       |
| `GET /api/v1/anatomy/assets/`                    | Activos 3D aprobados (`?region=`, que desde 1.3.0 incluye las subregiones, y `?layer=`)                                | Sí       |
| `GET /api/v1/anatomy/assets/{id}/manifest/`      | Manifiesto del visor ([3D_ENGINE](3D_ENGINE.md#manifiestos)). Desde 1.2.0, cada nodo incluye `name` (`es`, `en`, `la`) | —        |
| `GET /api/v1/anatomy/variants/`                  | Variantes publicadas (`?structure=`) con sus citas                                                                     | Sí       |
| `POST /api/v1/anatomy/reports/`                  | Reporte de un error (requiere sesión; 20 por hora)                                                                     | —        |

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

## Endpoints previstos

| Endpoint                                                                                              | Fase                               |
| ----------------------------------------------------------------------------------------------------- | ---------------------------------- |
| `GET /learning/courses/`, `GET /learning/lessons/`                                                    | 5 (cursos institucionales en la 8) |
| `GET /progress/dashboard/`, `GET /progress/structures/`                                               | 5                                  |
| `GET /assessments/quizzes/`, `POST /assessments/attempts/`, `POST /assessments/attempts/{id}/submit/` | 6                                  |
| `GET /clinical/cases/`                                                                                | 6                                  |
| `GET /institutions/`, `GET /institutions/{id}/members/`                                               | 8                                  |

Todos los endpoints anatómicos de la sección 11 del documento maestro están implementados.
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

La web añade encima el token y la renovación automática (`apps/web/src/services/`).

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
