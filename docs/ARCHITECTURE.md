# Arquitectura

> Estado: Fases 1 a 3 implementadas. Las piezas de fases posteriores aparecen marcadas como
> **previstas** o **propuesta**. Las decisiones están registradas en [decisions/](decisions/README.md).

## Visión general

```mermaid
flowchart LR
  subgraph Clientes
    W[Web<br/>React + Vite]
    M[Móvil<br/>React Native + Expo<br/>visor en WebView]
  end
  subgraph Backend[Backend: monolito modular Django + DRF]
    API[API REST /api/v1/<br/>JWT, permisos por rol,<br/>OpenAPI]
    WK[Worker y beat de Celery]
  end
  PG[(PostgreSQL 17)]
  RD[(Redis 7<br/>caché, límites, broker)]
  S3[(Almacenamiento S3 compatible<br/>+ CDN<br/><i>en desarrollo, /dev-assets</i>)]

  W -- "/api (mismo origen)" --> API
  M -- "/api (sesión nativa)" --> API
  API --> PG
  API --> RD
  WK --> RD
  WK --> PG
  W -. "modelos GLB" .-> S3
  M -. "modelos GLB y paquetes sin conexión" .-> S3
```

- **Monolito modular** (sin microservicios): un único despliegue de Django dividido en
  aplicaciones con una responsabilidad cada una. Las aplicaciones solo se comunican a
  través de sus servicios públicos, no de los modelos internos de otra aplicación.
- **Frontends independientes:** la web y la app móvil consumen la misma API.
- **Contrato explícito:** el backend exporta el esquema OpenAPI y los clientes generan sus
  tipos a partir de él ([ADR 0006](decisions/0006-contrato-openapi-cliente-generado.md)).
- **Mismo origen en la web:** el navegador habla siempre con el origen de la web; en
  desarrollo, Vite reenvía `/api` a Django, y en producción lo hace el Nginx de la imagen web
  (o la regla equivalente de la CDN; [ADR 0052](decisions/0052-imagenes-de-produccion.md)). Así
  la cookie del refresh token es de primera parte y no hace falta CORS.
- **Producción** (Fase 10, [DEPLOYMENT](DEPLOYMENT.md)): dos imágenes de contenedor, la del
  backend (Gunicorn; la misma para el worker y `beat`) y la de la web (Nginx con la SPA, la CSP y
  el proxy a la API), configuradas solo con variables de entorno. Sin desplegar: el proveedor lo
  elige el responsable ([ADR 0051](decisions/0051-produccion-topologia-y-proveedores.md)).
- **Observabilidad** ([ADR 0053](decisions/0053-observabilidad.md)): el primer middleware asigna
  a cada petición un `X-Request-ID` que acompaña a todos sus registros (JSON en producción);
  la salud tiene tres niveles: vida (`/health/live/`), dependencias (`/health/`) y tareas
  periódicas (`/health/scheduler/`, con el latido de `beat`).

## Backend (`apps/backend`)

| Capa               | Ubicación                                               | Responsabilidad                                                      |
| ------------------ | ------------------------------------------------------- | -------------------------------------------------------------------- |
| Configuración      | `config/settings/{base,development,test,production}.py` | Ajustes por entorno; todo lo variable llega por variables de entorno |
| Rutas              | `config/urls.py`, `config/api_v1.py`                    | Composición de las rutas de cada módulo bajo `/api/v1/`              |
| Módulos de dominio | `apps/<módulo>/`                                        | Modelos, servicios (casos de uso), serializadores, vistas, permisos  |
| Tareas asíncronas  | `config/celery.py`, `apps/*/tasks.py`                   | Celery con Redis como broker                                         |
| Traducciones       | `locale/es/`                                            | Mensajes de la API en español (inglés como idioma fuente)            |
| Pruebas            | `tests/`                                                | pytest con PostgreSQL y Redis reales                                 |

Reglas de diseño de cada módulo:

- **Las vistas no contienen lógica de negocio:** validan la entrada (serializadores),
  llaman a un servicio (`services.py`) y serializan la salida.
- **Seguro por defecto:** la clase de permiso por defecto es `IsAuthenticated`; cada vista
  pública lo declara explícitamente. Los permisos por rol están en
  `apps/accounts/permissions.py` (`require_roles(...)`).
- **Errores uniformes** `{code, detail, errors?}` ([ADR 0009](decisions/0009-formato-uniforme-de-errores.md)).
- **Idioma de la respuesta** según `Accept-Language` (español por defecto).

### Módulos

| Módulo          | Estado                              | Contenido                                                                                                                                                                                                                                                                                                                                                         |
| --------------- | ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `core`          | Fases 1-2 y 6                       | Estado del servicio, formato de errores, paginación, auditoría (`audit_logs`), estados editoriales comunes, piezas de la administración y adaptador de correo de Resend (Fase 6, ADR 0034)                                                                                                                                                                        |
| `accounts`      | Fases 1-2, 5 y 6                    | Usuarios, roles y JWT con cookie; detección de reutilización de refresh tokens y purga diaria (Celery beat); verificación del correo y restablecimiento de la contraseña (Fase 5, ADR 0028); verificación obligatoria al abrir el registro (Fase 6, ADR 0034)                                                                                                     |
| `anatomy`       | Fases 2, 5 y 6                      | Catálogos, estructuras, nombres, jerarquía, relaciones, detalles, accidentes, variantes, citas, flujo editorial, modelo de lectura publicado, reportes y API pública; glosario (Fase 5); importación del esqueleto real de BodyParts3D (Fase 6, ADR 0033)                                                                                                         |
| `review`        | Fase 6                              | Revisión académica: perfiles de revisor, historial inmutable por versión publicada, estado visible y formulario en la administración (ADR 0032)                                                                                                                                                                                                                   |
| `references`    | Fases 2 y 5                         | Fuentes bibliográficas verificables; bibliografía citada por el contenido publicado y su API (Fase 5)                                                                                                                                                                                                                                                             |
| `assets`        | Fases 2 y 5                         | Registro de procedencia, activos 3D e imágenes (texto alternativo y pie, Fase 5), archivos, mapeo nodo ↔ estructura con lateralidad y manifiestos                                                                                                                                                                                                                 |
| `learning`      | Fases 5 y 6                         | Lecciones, recorridos guiados, disecciones guiadas y casos clínicos (Fase 6): modelo, escenas, validación, instantáneas, flujo editorial y API pública (ADR 0029, 0030 y 0040)                                                                                                                                                                                    |
| `progress`      | Fases 5 y 6                         | Progreso por actividad, estructuras vistas, estudiadas y dominadas (con las evaluaciones, ADR 0040) y recomendaciones explicables (ADR 0031)                                                                                                                                                                                                                      |
| `assessments`   | Fase 6                              | Laboratorio de evaluación: evaluaciones, generación de preguntas desde el contenido publicado, intentos congelados, corrección en el servidor, tiempos y estadísticas (ADR 0040)                                                                                                                                                                                  |
| `clinical`      | Integrado en `learning`             | Los casos clínicos son un tipo de actividad (`CASE`) que se resuelve en `assessments` (ADR 0040)                                                                                                                                                                                                                                                                  |
| `institutions`  | Fase 8                              | Instituciones, membresías por rol e invitaciones; cursos con código, grupos, módulos y elementos (actividades o evaluaciones del curso); calificaciones con CSV y estadísticas; autorización en `access.py` (ADR 0045, 0046 y 0047)                                                                                                                               |
| `notifications` | Prevista (**propuesta**: tras la 9) | Notificaciones (la Fase 8 solo envía el correo de la invitación)                                                                                                                                                                                                                                                                                                  |
| `subscriptions` | Fase 9                              | Planes y funciones (catálogo en código), «Mi plan» (`entitlements.py`, la única fuente de verdad: suscripción, concesión manual, licencia institucional o personal de la plataforma), suscripciones, sesiones de pago, eventos firmados e idempotentes, proveedor por adaptador (simulado solo en desarrollo) y licencias institucionales (ADR 0048, 0049 y 0050) |

### Contenido anatómico: edición y publicación

```mermaid
flowchart LR
  E[Editores y revisores] --> ADM[Administración de Django<br/>acceso por roles]
  ADM --> SRV[Servicios editoriales<br/>validación, cuatro ojos, auditoría]
  SRV --> LIVE[(Tablas vivas<br/>copia de trabajo)]
  SRV -- publicar --> SNAP[(content_versions<br/>instantáneas)]
  SRV -- publicar --> READ[(Tablas de lectura<br/>published_*)]
  READ --> API[API pública /api/v1/anatomy/]
  API --> W2[Web, visor y móvil]
```

Las tablas vivas solo las edita la administración, siempre a través de los servicios. Las
tablas de lectura solo las escribe la publicación. La API pública solo lee estas últimas, así
que nada sin revisar llega a los estudiantes (ADR 0011 y ADR 0012).

Desde la Fase 6, la **revisión académica** va en paralelo: el revisor académico consulta el
contenido publicado y registra su decisión sobre cada versión (`academic_reviews`); el estado
(pendiente, aprobado o devuelto) se guarda en las tablas de lectura y la API y la web lo
muestran. No bloquea la publicación (ADR 0032). El contenido real importado
(`import_bodyparts3d_skeleton`) pasa por los mismos servicios editoriales.

## Web (`apps/web`)

| Carpeta                                | Contenido                                                                                         |
| -------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `src/app`                              | Rutas (React Router), proveedores, página de error y 404                                          |
| `src/features/<funcionalidad>`         | Pantallas, hooks y llamadas a la API de cada funcionalidad                                        |
| `src/components`                       | Componentes compartidos (`ui/` para los básicos: botón, campo, aviso...)                          |
| `src/layouts`                          | Estructura común (cabecera, navegación, pie)                                                      |
| `src/services`                         | Cliente HTTP, sesión y TanStack Query                                                             |
| `src/stores`                           | Estado global con Zustand (sesión en memoria, preferencias persistidas)                           |
| `src/i18n`                             | Textos en español e inglés con tipado completo ([ADR 0007](decisions/0007-i18n-tipado-minimo.md)) |
| `src/hooks`, `src/utils`, `src/styles` | Utilidades, validaciones, tokens de diseño                                                        |
| `src/test`                             | Utilidades de prueba (simulación de la API, renderizado con rutas)                                |

Funcionalidades actuales: `landing`, `authentication` (también los correos de la cuenta,
Fase 5), `dashboard`, `system-status`, `atlas` (Fase 4), `learning` y `library` (Fase 5),
`viewer` (visor 3D, Fase 3, cargado bajo demanda, con la guía de actividades de la Fase 5),
`assessments` (Fase 6), `courses` e `institutions` (Fase 8) y `billing` (Fase 9). `radiology` se creará en su fase;
los casos clínicos forman parte de `learning` y `assessments`. La disección virtual y la
disección guiada forman parte del visor.

`atlas` agrupa el acceso al contenido anatómico publicado que comparten el atlas y el visor:

| Archivo o carpeta                         | Contenido                                                                                                                                           |
| ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `atlas/api.ts`                            | Consultas de TanStack Query: catálogos, listados, sugerencias, ficha, relaciones, activos, reportes                                                 |
| `atlas/card/sections.ts`                  | Ficha por tipo a partir de la ficha y las relaciones (módulo puro, [ADR 0022](decisions/0022-ficha-por-tipo-a-partir-de-relaciones-tipadas.md))     |
| `atlas/card/*.tsx`                        | Presentación de la ficha: secciones, relaciones, bibliografía, reporte de errores                                                                   |
| `atlas/*Page.tsx`, `GlobalSearch.tsx`     | Inicio, sistemas, regiones, ficha completa, resultados y buscador global ([ADR 0023](decisions/0023-atlas-rutas-buscador-y-enlace-con-el-visor.md)) |
| `atlas/paths.ts`, `regions.ts`, `text.ts` | Rutas y enlaces profundos, árbol de regiones y textos localizados                                                                                   |

El visor importa del atlas los datos y la ficha (no al revés), y el atlas no importa Three.js:
sus páginas van en el paquete principal y el visor se sigue descargando solo al abrirlo.

**Flujo de la ficha:** `GET /structures/{id}/` y `GET /structures/{id}/relations/` →
`buildCardModel` (secciones del tipo, datos de cabecera, relaciones restantes y jerarquía) →
`StructureCardView` (página `/atlas/structures/:id`) o `CompactCard` (panel derecho del
visor, donde las estructuras del modelo se seleccionan en 3D).

`learning` y `library` (Fase 5) siguen la misma regla: usan los datos y componentes del atlas,
nunca Three.js. La guía de cada actividad en el visor vive en `viewer/guide/`:

| Archivo o carpeta                            | Contenido                                                                                                                                                                                                                                                                                 |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `learning/api.ts`, `paths.ts`                | Actividades y progreso (TanStack Query) y rutas, incluida la de la guía en el visor (`?leccion=`, `?recorrido=`, `?diseccion=` y `?paso=`)                                                                                                                                                |
| `learning/*Page.tsx`                         | Catálogo (`/learning`), actividad legible sin 3D (`/learning/:tipo/:slug`) y «Mi progreso» (`/app/progress`)                                                                                                                                                                              |
| `learning/components/`                       | Tarjeta de actividad, estado, imagen con licencia y «Aprende más» de la ficha                                                                                                                                                                                                             |
| `library/`                                   | Biblioteca (`/library`): glosario, imágenes y bibliografía citada                                                                                                                                                                                                                         |
| `viewer/guide/useGuide.ts`, `GuidePanel.tsx` | Estado de la guía en el espacio de trabajo del visor y pestaña «Guía» ([ADR 0030](decisions/0030-escenas-de-los-pasos-y-guia-en-el-visor.md))                                                                                                                                             |
| `assessments/`                               | Laboratorio de evaluación (Fase 6, ADR 0040): `/evaluations` (evaluaciones, casos y práctica libre), el intento (`/evaluations/attempts/:id`) con el visor del examen cargado solo si hay preguntas 3D (`components/QuizViewer.tsx`), resultados y `/evaluations/statistics`              |
| `courses/`                                   | Plataforma universitaria (Fase 8, ADR 0045 y 0046): «Mis cursos» (`/app/courses`), invitaciones (`/app/invitations`) y el curso (`/app/courses/:id`): vista del estudiante o panel docente con pestañas (contenido, estudiantes y grupos, calificaciones con CSV, estadísticas y ajustes) |
| `institutions/`                              | Administración institucional (`/app/institutions/:id`): miembros y roles, invitaciones, cursos y estadísticas agregadas (ADR 0047)                                                                                                                                                        |
| `billing/`                                   | Planes (Fase 9, ADR 0048 y 0049): `/plans` (sin precios), «Mi plan» (`/app/subscription`: cancelar y mantener), la página del pago simulado (`/billing/simulated/:id`, solo desarrollo) y los avisos Plus (`PlusBadge`, `PlusLocked`) de las actividades y las estadísticas               |

**Flujo de un paso guiado:** `GET /learning/{tipo}/{slug}/` → escena efectiva del paso →
`sanitizeScene` → `AnatomyViewer.applyScene` (parte del estado inicial del modelo) → la
dirección refleja `?paso=` y, con sesión, `PUT /progress/activities/{tipo}/{slug}/` guarda el
paso.

`vite-plugins/viewerAssets.ts` sirve los decodificadores del visor (Draco y Basis) desde el
propio origen y, solo en desarrollo, los modelos de `dev-assets/`
([3D_ENGINE](3D_ENGINE.md#decodificadores-y-archivos-de-desarrollo)).

**Estado:** TanStack Query para datos del servidor; Zustand solo para estado de cliente
(sesión y preferencias, también las del visor). El estado del visor 3D vive en su núcleo
(`ViewerStore` de `viewer-core`) y React lo lee con `useSyncExternalStore`. El access token
vive únicamente en memoria.

### Flujo de sesión

```mermaid
sequenceDiagram
  participant N as Navegador (web)
  participant A as API Django
  N->>A: POST /api/v1/auth/login/ (X-Requested-With)
  A-->>N: 200 {access, access_expires_in, user} + Set-Cookie alab_refresh (httpOnly, SameSite=Strict, Path=/api/v1/auth/) y alab_has_session=1 (sin secreto)
  N->>A: GET /api/v1/users/me/ (Authorization: Bearer access)
  A-->>N: 200 usuario
  Note over N: Al caducar el access token (10 min)
  N->>A: GET /api/v1/... → 401
  N->>A: POST /api/v1/auth/refresh/ (cookie, una sola petición entre pestañas)
  A-->>N: 200 nuevo access + nueva cookie (la anterior pasa a la lista negra)
  N->>A: Repite la petición original con el nuevo token
```

Al arrancar (p. ej., tras recargar), la web solo pide `/auth/refresh/` si existe el indicador
`alab_has_session`, que el backend pone y borra junto a la cookie del refresh token (Fase 10):
una visita anónima no produce un `401`.

Detalle y alternativas en [ADR 0004](decisions/0004-jwt-access-en-memoria-refresh-en-cookie.md).

## App móvil (`apps/mobile`)

Expo SDK 58 con React Native 0.88, expo-router y TypeScript estricto
([apps/mobile](../apps/mobile/README.md)). Comparte con la web el contrato de la API
(`api-client`), el dominio (`anatomy-domain`) y el núcleo del visor.

- **Visor 3D** ([ADR 0041](decisions/0041-visor-movil-en-webview-con-viewer-core.md)).
  `viewer-core` corre en una WebView con una página local de `viewer-bridge`. La interfaz es
  nativa y habla con la página por un protocolo tipado de comandos y eventos.
  - La app descarga y comprueba los modelos.
  - La página solo lee archivos locales.
- **Sesión** ([ADR 0042](decisions/0042-sesion-en-la-app-nativa.md)). Endpoints
  `/auth/native/`. El refresh token se guarda en el llavero del dispositivo; el access token,
  en memoria.
- **Sin conexión** ([ADR 0043](decisions/0043-contenido-sin-conexion-y-sincronizacion.md)).
  Un paquete por modelo 3D, comprobado con SHA-256 y con su versión. Lecturas con respaldo
  local cuando no hay red. Cola de progreso idempotente que se sincroniza al recuperar la
  conexión.

```mermaid
flowchart LR
  subgraph App[App nativa]
    UI[Pantallas y componentes nativos]
    Q[TanStack Query + Zustand]
    OF[Almacenamiento local:<br/>paquetes, caché, cola]
    WV[WebView: página local<br/>viewer-core + three.js]
  end
  UI -- comandos --> WV
  WV -- eventos --> UI
  Q --> API[API /api/v1/]
  Q -. sin red .-> OF
  OF -- manifiesto y GLB locales --> WV
```

## Paquetes compartidos (`packages/`)

| Paquete          | Estado      | Contenido                                                                                                                                                          |
| ---------------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `api-client`     | Fase 1      | Tipos generados desde OpenAPI, cliente `openapi-fetch`, `ApiError` y utilidades                                                                                    |
| `viewer-core`    | Fase 3      | Núcleo del visor 3D sobre Three.js, independiente de React ([3D_ENGINE](3D_ENGINE.md), ADR 0018)                                                                   |
| `anatomy-domain` | Fase 7      | Ficha por tipo, vocabulario del atlas, ayudas de las evaluaciones y datos FICTICIOS de prueba, compartidos por web y móvil                                         |
| `viewer-bridge`  | Fase 7      | Página del visor para la WebView de la app y protocolo tipado entre la app y la página (ADR 0041)                                                                  |
| `design-system`  | Por decidir | Los tokens del [sistema de diseño](DESIGN_SYSTEM.md) se replican en la app (`apps/mobile/src/theme`): compartir componentes entre web y nativo no compensa todavía |
| `validation`     | Por decidir | Las validaciones de formularios las hace el backend; la app solo comprueba campos obligatorios                                                                     |
| `shared-types`   | Previsto    | Solo tipos que no procedan de la API (los de la API los genera `api-client`)                                                                                       |

Herramientas (`tools/`, fuera del código que se distribuye):

| Paquete                | Estado | Contenido                                                                                  |
| ---------------------- | ------ | ------------------------------------------------------------------------------------------ |
| `tools/asset-pipeline` | Fase 3 | Modelo geométrico FICTICIO de desarrollo e inspección de GLB con glTF Transform (ADR 0020) |

## Estructura del monorepositorio

Se mantiene la estructura de la sección 5 del documento maestro. Las ampliaciones están
justificadas en la tabla posterior. Git no guarda carpetas vacías: cada carpeta prevista se
crea con su primer archivo.

```text
ANATOMY-LAB-3D/
├── apps/
│   ├── backend/                  Django + DRF
│   │   ├── apps/
│   │   │   ├── core/             [F1] salud, errores, paginación
│   │   │   ├── accounts/         [F1] usuarios, roles, JWT
│   │   │   └── anatomy/ references/ assets/ learning/ progress/ assessments/ review/
│   │   │       offline/ institutions/ subscriptions/  [F2-F9]
│   │   │       notifications/                         [prevista]
│   │   ├── config/               ajustes, rutas, Celery
│   │   ├── locale/               traducciones de la API
│   │   ├── requirements/         dependencias (.in → .txt fijados)
│   │   ├── tests/
│   │   └── manage.py
│   ├── web/                      React + TypeScript + Vite
│   │   ├── public/
│   │   ├── dev-assets/           [F3] modelo ficticio (solo desarrollo, fuera del build)
│   │   ├── vite-plugins/         [F3] decodificadores y dev-assets del visor
│   │   └── src/ app/ components/ features/ hooks/ i18n/ layouts/
│   │            services/ stores/ styles/ test/ utils/
│   └── mobile/                   [F7] React Native + Expo: app/, src/, e2e/ (Maestro)
├── packages/
│   ├── api-client/               [F1] contrato OpenAPI y cliente tipado
│   ├── viewer-core/              [F3] núcleo del visor 3D (Three.js, sin React)
│   ├── viewer-bridge/            [F7] visor para la WebView de la app
│   └── anatomy-domain/           [F7] dominio compartido por web y móvil
├── assets/anatomy/               [F2-F3] manifiestos y activos optimizados por región
├── infrastructure/
│   ├── docker/                   [F1] Dockerfiles de backend y web
│   └── nginx/ monitoring/ deployment/   [F10]
├── docs/                         documentación (14 documentos obligatorios en la raíz)
│   ├── architecture/ decisions/ setup/ reports/
│   └── database/ api/ anatomy/ licensing/ security/   (cuando tengan contenido)
├── scripts/                      verificación del entorno (Windows y Linux/macOS)
├── tests/e2e/                    [F1] Playwright sobre el stack completo
├── tools/asset-pipeline/         [F3] herramientas de activos 3D (desarrollo)
├── .github/workflows/            [F1] ci.yml (integración continua); [F7] mobile.yml (Android e iOS)
├── docker-compose.yml
├── pnpm-workspace.yaml
├── package.json
└── README.md
```

| Ampliación respecto al documento maestro          | Motivo                                                                                |
| ------------------------------------------------- | ------------------------------------------------------------------------------------- |
| `apps/backend/apps/core/`                         | Piezas transversales (salud, errores, paginación) que no pertenecen a ningún dominio  |
| `apps/backend/config/settings/` por entorno       | Separar desarrollo, pruebas y producción (sección 4.5)                                |
| `apps/backend/locale/`                            | Mensajes de la API en español                                                         |
| `apps/web/src/i18n/` y `src/test/`                | Textos bilingües tipados y utilidades de prueba                                       |
| `packages/viewer-core/`                           | Visor testeable y separado de React (sección 8.4, ADR 0018)                           |
| `tools/asset-pipeline/`                           | Generar e inspeccionar activos 3D sin mezclarlo con el código distribuido (ADR 0020)  |
| `apps/web/dev-assets/` y `apps/web/vite-plugins/` | Modelos de desarrollo (ficticio y esqueleto real) y decodificadores del propio origen |
| `apps/backend/apps/anatomy/data/bodyparts3d/`     | Datos del esqueleto real: modelo generado y curación versionada (ADR 0033)            |
| `docs/setup/` y `docs/reports/`                   | Guía de instalación e informes de fase                                                |
| `tests/e2e/` como paquete del espacio de trabajo  | Playwright con sus propias dependencias                                               |
| `.github/workflows/`                              | Integración continua (sección 4.5)                                                    |
| `packages/viewer-bridge/`                         | El visor de la web dentro de la WebView de la app (ADR 0041)                          |
| `apps/mobile/e2e/`                                | Flujos táctiles de Maestro y scripts de la CI nativa (ADR 0044)                       |

## Versiones de referencia

| Componente      | Versión | Componente                    | Versión    |
| --------------- | ------- | ----------------------------- | ---------- |
| Node.js         | 24 LTS  | Python                        | 3.13       |
| pnpm            | 10.34   | Django                        | 5.2 LTS    |
| TypeScript      | 6.0     | Django REST Framework         | 3.18       |
| React           | 19.3    | djangorestframework-simplejwt | 5.5        |
| Vite            | 8.4     | drf-spectacular               | 0.30       |
| Tailwind CSS    | 4.3     | Celery                        | 5.7        |
| React Router    | 8.5     | psycopg                       | 3.3        |
| TanStack Query  | 5.108   | PostgreSQL                    | 17         |
| Zustand         | 5.1     | Redis                         | 7          |
| Vitest          | 5.1     | pytest                        | 9.2        |
| Playwright      | 1.65    | Ruff                          | 0.17       |
| Three.js        | r187    | React Three Fiber / Drei      | 9.8 / 10.7 |
| camera-controls | 3.1     | glTF Transform (herramientas) | 4.5        |
| Expo SDK        | 58      | React Native                  | 0.88       |
| expo-router     | 58.1    | react-native-webview          | 14.0       |
| Jest (app)      | 30      | Maestro (CI nativa)           | 2.14       |

## Entornos

| Entorno    | Ajustes                       | Uso                                                                             |
| ---------- | ----------------------------- | ------------------------------------------------------------------------------- |
| Desarrollo | `config.settings.development` | Docker Compose o modo híbrido ([LOCAL_DEVELOPMENT](setup/LOCAL_DEVELOPMENT.md)) |
| Pruebas    | `config.settings.test`        | pytest local y en CI (PostgreSQL y Redis reales)                                |
| Producción | `config.settings.production`  | Imágenes de producción ([DEPLOYMENT](DEPLOYMENT.md)); exige secretos y HTTPS    |
| Build      | `config.settings.build`       | Solo `collectstatic` al construir la imagen del backend (sin secretos)          |
