# Informe de la Fase 10: Producción

> Fecha: 22 de diciembre de 2026. Entregable del documento maestro: **producto preparado para
> el lanzamiento** («Seguridad. Pruebas. Rendimiento. Despliegue. Monitoreo. Backups.
> Documentación final»). El responsable autorizó la fase el 22-12-2026. Estructura según la
> metodología obligatoria (sección 23).
>
> **Estado: terminada en lo técnico, sin desplegar.** Las dos imágenes de producción, el compose
> de un servidor, la prueba de humo, las copias cifradas con su restauración, la CSP, la
> auditoría de dependencias y secretos y los presupuestos de rendimiento existen y se prueban en
> la CI en cada envío. **No hay ningún entorno de producción**: la sección 20 pide elegir los
> proveedores tras evaluar costes, requisitos y disponibilidad, y no está autorizado crear
> cuentas, secretos ni infraestructura. El lanzamiento depende de esas decisiones del
> responsable, de la revisión académica del contenido y de la revisión legal.

## Resumen

| Requisito (documento maestro)                        | Resultado                                                                                                                                                                                                                                                    | Detalle                              |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------ |
| Seguridad                                            | **Hecho.** CSP estricta sin scripts en línea, probada en los tres navegadores contra la imagen de producción; imágenes sin privilegios; gitleaks en todo el historial, pip-audit y `pnpm audit` en la CI; administración nunca en la raíz; sin `401` anónimo | SECURITY                             |
| Pruebas                                              | **Hecho.** Trabajo «Producción» (imágenes, compose, migraciones, humo, latido, `check --deploy`), E2E sobre la web de producción, restauración en cada envío, presupuestos de consultas y de tamaño; 568 pruebas del backend y 291 de la web                 | TESTING                              |
| Rendimiento                                          | **Hecho.** Sin N+1 en los endpoints principales (con prueba que lo detecta), Lighthouse de 94 a 96 en rendimiento y 100 en accesibilidad, buenas prácticas y SEO, y línea base de carga de la API                                                            | TESTING, sección «Rendimiento»       |
| Despliegue                                           | **Preparado, sin desplegar.** Dos imágenes, compose de un servidor (forma A), guía para una plataforma de contenedores (forma B), matriz para elegir los proveedores; el flujo de publicación se escribe con el proveedor elegido                            | ADR 0051 y 0052, DEPLOYMENT          |
| Monitoreo                                            | **Hecho.** Registros JSON con `request_id` en Django, Celery, Gunicorn y Nginx; salud de vida, de dependencias y de las tareas periódicas (latido de `beat`); seguimiento de errores opcional sin datos personales                                           | ADR 0053, OPERATIONS                 |
| Backups                                              | **Hecho.** Copia cifrada con age (clave pública en el servidor), subida opcional a otra cuenta, restauración solo en una base de datos vacía, comparación de recuentos; probada en local y en cada envío de la CI                                            | ADR 0054, OPERATIONS                 |
| Documentación final                                  | **Hecho.** DEPLOYMENT reescrito, manual de operación nuevo y todos los documentos al día                                                                                                                                                                     | Sección 13                           |
| «Elegir proveedores después de evaluar costos…»      | **Cumplido.** Matriz de requisitos sin precios inventados; la elección es del responsable                                                                                                                                                                    | DEPLOYMENT, «Elegir los proveedores» |
| «No comprometerse con servicios pagos innecesarios…» | **Cumplido.** Nada contratado; todo se prueba en local y en la CI con secretos ficticios de un solo uso                                                                                                                                                      | —                                    |

## 1. Objetivo

Dejar el producto listo para lanzarse sin contratar nada: artefactos de producción independientes
del proveedor, probados en la CI, con la seguridad, la observabilidad, las copias de seguridad y
el rendimiento verificados, y la documentación para que elegir el proveedor se reduzca a crear
cuentas, guardar secretos y seguir los pasos.

## 2. Descripción técnica

- **Imágenes** ([ADR 0052](../decisions/0052-imagenes-de-produccion.md)):
  - Backend (`infrastructure/docker/backend/Dockerfile`, etapa `production`, 354 MB): Gunicorn
    con registros de acceso JSON, WhiteNoise para los estáticos de la administración (huellas,
    gzip y caché inmutable), `collectstatic` con ajustes de build sin secretos
    (`config/settings/build.py`), usuario 10001 y `HEALTHCHECK` con
    `manage.py healthcheck --http`.
  - Web (`infrastructure/docker/web/Dockerfile`, etapa `production`, 107 MB): build de Vite sin
    mapas de código servido por Nginx sin privilegios (uid 101), con caché por tipo de archivo,
    `.glb` y `.wasm` con su tipo, vuelta de la SPA a `index.html`, proxy de `/api`, `/admin` y
    `/static` con `X-Request-ID` y cabeceras de seguridad con una CSP estricta.
- **Compose de producción** (`infrastructure/production/`): web, backend, worker, `beat`,
  migraciones como paso de publicación (perfil `release`) y PostgreSQL y Redis opcionales
  (perfil `autonomo`); contenedores de solo lectura, `cap_drop: ALL` y `no-new-privileges`;
  `.env.example` y `smoke-test.sh`.
- **Observabilidad** ([ADR 0053](../decisions/0053-observabilidad.md)): `RequestIdMiddleware`
  (el primero), `JsonFormatter`, `GET /api/v1/health/live/`, `GET /api/v1/health/scheduler/` con
  la tarea `core.heartbeat` cada minuto, la orden `healthcheck` y Sentry opcional con
  `data_collection` estricto y filtrado de eventos. Contrato de la API 1.10.0.
- **Copias** ([ADR 0054](../decisions/0054-copias-de-seguridad-y-restauracion.md)):
  `scripts/backup/backup-postgres.sh`, `restore-postgres.sh` y `compare-databases.sh`.
- **Seguridad**: CSP (el script del tema pasa a `/theme-init.js`), indicador de sesión
  `alab_has_session` (la web ya no pide `/auth/refresh/` sin sesión), `DJANGO_ADMIN_URL`
  normalizada, W021 callado solo sin precarga HSTS, `.gitleaks.toml` y avisos aceptados de
  `pnpm audit` con su motivo.
- **Rendimiento**: `tests/core/test_query_budget.py`, `apps/web/scripts/check-bundle-size.mjs`,
  `scripts/perf/load_test.py`, `robots.txt` y la reserva de sitio en `/plans`.
- **CI** (`.github/workflows/ci.yml`): trabajos nuevos «Producción» y «Seguridad»; en las E2E,
  la imagen web de producción con 45 pruebas vigiladas por la CSP y, en Chromium, la copia y su
  restauración; en el frontend, el presupuesto de tamaño.

## 3. Archivos creados

| Archivo                                                                    | Para qué                                                   |
| -------------------------------------------------------------------------- | ---------------------------------------------------------- |
| `docs/decisions/0051` a `0054`                                             | Topología y proveedores, imágenes, observabilidad, copias  |
| `apps/backend/apps/core/request_id.py`, `observability.py`, `scheduler.py` | Identificador de petición, registros JSON y Sentry, latido |
| `apps/backend/apps/core/management/commands/healthcheck.py`                | Salud desde dentro del contenedor                          |
| `apps/backend/config/settings/build.py`, `apps/backend/gunicorn.conf.py`   | `collectstatic` en el build y configuración de Gunicorn    |
| `apps/backend/tests/core/test_observability.py`, `test_query_budget.py`    | 17 y 13 pruebas                                            |
| `apps/web/public/theme-init.js`, `apps/web/public/robots.txt`              | Tema sin script en línea y `robots.txt`                    |
| `apps/web/scripts/check-bundle-size.mjs`                                   | Presupuesto de tamaño de la web                            |
| `infrastructure/docker/web/nginx/` (configuración y plantillas)            | Nginx de la imagen web                                     |
| `infrastructure/production/compose.yml`, `.env.example`, `smoke-test.sh`   | Forma A y prueba de humo                                   |
| `scripts/backup/` (tres scripts), `scripts/perf/load_test.py`              | Copias y prueba de carga                                   |
| `.gitleaks.toml`                                                           | Búsqueda de secretos con su única excepción                |
| `docs/OPERATIONS.md`, este informe                                         | Manual de operación e informe                              |

## 4. Archivos modificados

- Backend: `config/settings/base.py` (middleware, registros, latido, `STATIC_ROOT`,
  almacenamiento de producción, ruta de la administración, contrato 1.10.0),
  `config/settings/production.py` (WhiteNoise, JSON, Sentry opcional, rutas de salud sin
  redirección, W021), `config/api_v1.py`, `apps/core/views.py`, `serializers.py`, `tasks.py`,
  `apps/accounts/cookies.py` (indicador de sesión), requisitos, `.dockerignore` y pruebas
  (`test_infrastructure.py`, `test_auth_api.py`).
- Web: `index.html`, `services/session.ts` y su prueba, `test/setup.ts`,
  `app/indexHtml.test.ts`, `features/billing/PlansPage.tsx`, `package.json` (`size`).
- Contrato y cliente: `packages/api-client/openapi/schema.yaml` y `src/generated/schema.ts`.
- Docker y CI: los dos Dockerfiles, `.dockerignore` raíz (lista de permitidos), `ci.yml`,
  `pnpm-workspace.yaml` (`auditConfig`).
- E2E: `support/fixtures.ts` (vigilancia de la CSP) y `specs/account.spec.ts` (indicador).
- Documentación: sección 13.

## 5. Dependencias

- Backend: `whitenoise` 6.12.0 y `sentry-sdk` 3.1.0 (con `certifi` 2026.11.20 y `urllib3`
  2.8.1). Licencias MIT y MPL-2.0 ([LICENSING](../LICENSING.md)). Sin dependencias nuevas de
  JavaScript.
- Imágenes base: `python:3.13-slim` (ya existente), `node:24-alpine` (build) y
  `nginx:1.31-alpine`.
- CI: gitleaks 8.30.1 (imagen oficial), pip-audit 2.10.1 y age (paquete de Ubuntu).

## 6. Comandos exactos

```bash
docker build --target production -f infrastructure/docker/backend/Dockerfile -t anatomy-lab-3d/backend:prod apps/backend
```

```bash
docker build --target production -f infrastructure/docker/web/Dockerfile -t anatomy-lab-3d/web:prod .
```

```bash
cd infrastructure/production && docker compose --profile autonomo --profile release run --rm migrate && docker compose --profile autonomo up -d --wait
```

```bash
infrastructure/production/smoke-test.sh http://localhost:8080 anatomylab.example.com
```

```bash
pnpm --filter @anatomy-lab/web build && pnpm --filter @anatomy-lab/web size
```

```bash
python3 scripts/perf/load_test.py http://localhost:8080 --host anatomylab.example.com --concurrency 8 --seconds 20
```

Copias y restauración: [OPERATIONS](../OPERATIONS.md#copias-de-seguridad).

## 7. Código

Los puntos de entrada están en la sección 2; cada archivo explica en su cabecera qué hace y por
qué. Las decisiones, en los ADR 0051 a 0054.

## 8. Funcionamiento

- Una petición entra por la CDN, llega al Nginx de la imagen web (que sirve la SPA o reenvía
  `/api`), recibe un `X-Request-ID` y se registra en JSON en Nginx y Django con el mismo
  identificador.
- `beat` programa `core.heartbeat` cada minuto; si deja de llegar, `/api/v1/health/scheduler/`
  responde `503` y el monitor avisa.
- Cada noche, la copia cifrada sale hacia otra cuenta; restaurarla exige la clave privada, que
  no está en el servidor.
- La web solo renueva la sesión al arrancar si existe el indicador `alab_has_session`.

## 9. Pruebas

| Suite                                 | Resultado (local, 22-12-2026)                                                                                                                                                                                           |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Backend                               | **568 pruebas** (38 nuevas: 17 de observabilidad, 13 de presupuesto de consultas y 8 de infraestructura de producción), 97,27 % de cobertura                                                                            |
| Web                                   | **291 pruebas** (2 nuevas del indicador de sesión; la del script de arranque, adaptada), 96,58 % de sentencias y 86,82 % de ramas                                                                                       |
| E2E (Chromium, stack de desarrollo)   | **55 de 55**, con las comprobaciones nuevas del indicador de sesión                                                                                                                                                     |
| E2E sobre la web de producción        | **45 de 45** (las 6 especificaciones de la pasada de la CI) con `E2E_FAIL_ON_CSP=1`: ninguna infracción de la CSP                                                                                                       |
| Compose de producción                 | Servicios sanos, 17 de 17 comprobaciones de la prueba de humo, latido de `beat` recibido (`/api/v1/health/scheduler/` en `200`) y `check --deploy --fail-level WARNING` sin avisos                                      |
| Copia y restauración                  | 86 tablas con los mismos recuentos, `migrate --check` correcto y negativa a restaurar encima                                                                                                                            |
| Seguridad                             | gitleaks sin hallazgos en los 146 commits (en los archivos nuevos, solo las contraseñas FICTICIAS exceptuadas); pip-audit sin vulnerabilidades; `pnpm audit --prod --audit-level high` correcto (1 aviso alto aceptado) |
| Mutación del presupuesto de consultas | Al quitar un `prefetch_related`, la prueba falla (27 → 45 consultas al crecer el curso)                                                                                                                                 |

Núcleo del visor, dominio, puente, cliente de la API, herramientas de activos y app móvil: sin
cambios en esta fase.

## 10. Resultado esperado

Con los mismos artefactos se puede desplegar en un servidor con Docker o en una plataforma de
contenedores, con HTTPS, cabeceras y CSP, salud por niveles, registros correlacionables, copias
cifradas y restauración probada, en cuanto el responsable elija el proveedor y cree los
secretos.

## 11. Posibles errores

- **`check --deploy` falla al arrancar en producción**: falta una variable obligatoria o tiene un
  valor de desarrollo; el mensaje dice cuál ([DEPLOYMENT](../DEPLOYMENT.md#variables-de-entorno-de-producción)).
- **Todas las peticiones reciben `429`**: `DJANGO_NUM_PROXIES` menor que los proxies reales
  ([OPERATIONS](../OPERATIONS.md#muchos-429)).
- **El visor no carga los modelos en producción**: `ASSETS_ORIGIN` (CSP) no coincide con el
  origen de `ANATOMY_ASSETS_BASE_URL`, o la CDN no permite CORS desde la web.
- **Sesiones abiertas antes de esta versión**: hay que volver a entrar una vez (falta el
  indicador). No afecta a ningún usuario real: no hay producción.

## 12. Cómo verificar que funciona

Seguir los comandos de la sección 6 (o mirar el trabajo «Producción» de la CI), abrir
`http://localhost:8080` con la cabecera `Host` de `DJANGO_ALLOWED_HOSTS` y comprobar en las
herramientas del navegador la CSP, el `X-Request-ID` de cada respuesta de la API y que no hay
errores de consola.

## 13. Documentación actualizada

[DEPLOYMENT](../DEPLOYMENT.md) (reescrito), [OPERATIONS](../OPERATIONS.md) (nuevo),
[SECURITY](../SECURITY.md), [TESTING](../TESTING.md), [ARCHITECTURE](../ARCHITECTURE.md),
[API_SPECIFICATION](../API_SPECIFICATION.md) (1.10.0), [LICENSING](../LICENSING.md),
[ROADMAP](../ROADMAP.md), [PROJECT_MASTER](../PROJECT_MASTER.md),
[CHANGELOG](../CHANGELOG.md), [LOCAL_DEVELOPMENT](../setup/LOCAL_DEVELOPMENT.md), el
[README](../../README.md), el registro de decisiones y el
[informe de la Fase 9](PHASE_9_REPORT.md) (resultado final de su CI).

## Demostración pública e integración en main (22-12-2026)

Tras el cierre, el responsable pidió dejarlo todo listo para enseñarlo y decidió: **demostración
pública en internet** en un **servidor con Docker** que crea él, con una **dirección gratuita**
(sslip.io), con **todo el contenido** (los ejemplos FICTICIOS marcados) y con **cuentas de
demostración**; y **fusionar la PR #2 en main** con la CI en verde
([ADR 0055](../decisions/0055-demostracion-publica.md), [DEMO](../DEMO.md)).

- **Ajustes `config.settings.demo`**: los de producción con tres excepciones (datos FICTICIOS,
  pago simulado con clave aleatoria y correos descartados sin exigir confirmación). La orden
  **`setup_demo`** (idempotente, solo en la demostración) carga los ejemplos, la universidad de
  ejemplo con sus cuentas, la anatomía real y la cuenta del responsable, y deja sin contraseña las
  cuentas editoriales ficticias.
- **Infraestructura** (`infrastructure/demo/`): superposición del compose con **Caddy** (HTTPS
  automático) y los modelos 3D servidos por la web en `/modelos/`; **instalador de un comando**
  (`install.sh`, dentro de `main()` para que `curl … | sudo bash` no pierda líneas), `update.sh`
  y `reset.sh` con su temporizador de systemd.
- **Verificación local** (como en un servidor, con `localhost` y la CA local de Caddy): el
  instalador completo (también por tubería), con 2427 estructuras y 6 activos publicados; los 4
  modelos reales y el ficticio servidos desde `/modelos/` con `model/gltf-binary` y su SHA-256;
  la prueba de humo (17 de 17, administración en su ruta aleatoria y redirección de Caddy a
  HTTPS); **13 de 13 E2E en el navegador por HTTPS con la CSP vigilada** (visor con los cuatro
  modelos reales, aprendizaje, pago simulado); las cuentas de demostración entran y las
  editoriales no; el **reinicio** borró las 2 cuentas que crearon las E2E (9 → 7) y la
  **actualización** conservó los secretos y no volvió a importar nada.
- **Pruebas nuevas**: el backend pasa a **580 pruebas** (97,28 % de cobertura): 10 de la
  demostración (`tests/core/test_demo.py`) y las de la ruta de la administración; el trabajo
  «Demostración pública» de la CI y `shellcheck` en «Seguridad».
- **Hallazgos** (siguen la numeración de los de la fase):
  - **12. La administración en una ruta no predecible quedaba inaccesible en producción**: la
    web solo reenvía `/api/`, `/admin/` y `/static/` al backend, y la guía recomendaba
    `gestion-xxxxxxxx/`. Producción exige ahora que cuelgue de `admin/`
    (`admin/gestion-xxxxxxxx/`), con pruebas, y la prueba de humo admite la ruta.
  - **13. Dos comprobaciones con `curl | grep -q` bajo `pipefail`** (prueba de humo y
    verificación del entorno) podían fallar aunque el texto estuviera, si `grep` terminaba antes
    que `curl`: corregidas (lo detectó shellcheck, que ahora pasa en la CI).
  - **14. Un toque de la app móvil podía cerrar la sesión** (iOS, CI de `ca9016b`): la pantalla
    de la cuenta cambia de tamaño al reconectar (desaparecen los avisos «sin conexión» y
    «progreso pendiente» y aparece el plan, que hasta entonces no ocupa sitio) y, en un
    simulador muy lento, «Cerrar sesión» se movió al sitio de «Descargas sin conexión» justo
    durante el toque. Los flujos 05 y 07 esperan ahora a que la cuenta termine de reconectar
    antes de tocar. Y, a petición del responsable (22-12-2026), la app **pide confirmación al
    cerrar la sesión** y **reserva el sitio del plan** mientras llega o no hay conexión (2
    pruebas nuevas; la app pasa a 125).

Lo que queda para enseñarlo: que el responsable cree el servidor (Ubuntu 24.04, 2 vCPU, 4 GB,
puertos 22, 80 y 443) y pegue el comando de [DEMO](../DEMO.md).

## Edición estática en claude.ai (24-12-2026)

El responsable pidió una publicación funcional sin crear cuentas. Como un servidor exige una
cuenta y un pago, se hizo la **edición estática** ([ADR 0056](../decisions/0056-edicion-estatica.md)):
la misma web, sin servidor, con una copia del contenido público. Está en
**<https://alejgch5.github.io/ANATOMY-LAB-3D/>** (GitHub Pages, rama `gh-pages`, con permiso del
responsable) y en una página de claude.ai del responsable,
<https://claude.ai/artifact/U6PZUWc2KDFmj3maW5yxrK>, privada hasta que la comparta.

- **Cómo:** `export_static_edition` exporta las respuestas de las vistas reales (23 MB: 2427
  fichas en 64 grupos, 5421 términos, 5 manifiestos, 5 actividades y 8 fuentes) y
  `vite build --mode static` compila la web con rutas relativas y enrutador por `#`. Junto a ella
  van los datos y los modelos: 128 MB en 112 archivos. Las peticiones a `/api/v1` las responde
  el navegador con los filtros, la paginación y los errores del backend, y con un puerto de
  `pg_trgm` para la búsqueda.
- **Verificación:** 723 de 724 búsquedas idénticas al backend (la otra, un empate entre nombres
  iguales) y el glosario, 9 de 9. En un iframe aislado con la CSP de claude.ai, 12 de 12 pasos con
  y sin WebAssembly. En el visor real de claude.ai: portada, navegación, el atlas con sus datos y
  el aviso del visor. Pruebas: 51 en la web, 7 en el backend y 2 en `viewer-core`. Gitleaks sin
  hallazgos en lo publicado. El build normal no lleva la API estática y sigue dentro de su
  presupuesto.
- **Hallazgos:**
  - **15. En claude.ai, los `.glb` se sirven como descargas:** un enlace público no los entrega
    (en la comprobación, `415`). Lo ven el responsable, su organización y quien invite como
    comentarista o editor. Con el enlace público, el visor dice por qué falta el modelo. Con el
    permiso del responsable, la edición está también en GitHub Pages, que lo sirve todo.
    Desde la sesión no se puede usar la API de Pages, pero GitHub lo activó al recibir la rama
    `gh-pages`; el despliegue terminó bien en la primera ejecución.
  - **16. Todos los modelos reales usan Draco**, y su decodificador usa WebAssembly. Si la página
    no puede compilarlo (CSP sin `'wasm-unsafe-eval'`), el visor usa ahora el decodificador en
    JavaScript; se comprobó con la CSP bloqueándolo.
  - **17. El build normal emitía el fragmento de la API estática**, aunque nunca lo cargaba:
    `main.tsx` compara ahora la variable del build directamente y ya no se emite.
  - **18. Un identificador de un grupo de fichas sin estructuras daba un error en lugar de un
    404:** el exportador escribe siempre todos los grupos.
  - **19. La insignia de la portada seguía en «Fase 8»:** ahora dice «Fase 10: producción».

## Ejecuciones de la CI

| Commit           | Ejecución   | Resultado                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| ---------------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `d675c67`        | 51079677941 | Seguridad (147 commits sin secretos, pip-audit y `pnpm audit` correctos), backend (568 pruebas, 97,27 %), frontend (web 96,58 % de sentencias y 86,86 % de ramas; presupuesto de tamaño correcto), **Producción** (prueba de humo, latido y `check --deploy`) y E2E en Chromium y Firefox (55 de 55 y, sobre la web de producción, 45 de 45; en Chromium, copia restaurada con 86 tablas iguales) **en verde**. WebKit: 55 de 55, pero en la pasada de la CSP fallaron 3 pruebas (las que hacen capturas del lienzo) por los estilos que Playwright inserta en WebKit antes de cada captura (hallazgo 11; corregido en el commit siguiente) |
| `d675c67`        | 51079677587 | App móvil: **Android, 8 de 8 flujos**. iOS no llegó a empezar: GitHub no consiguió un ejecutor de macOS («not acquired… capacity constraints»); se relanzó una vez ese trabajo                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `4f5cfa1`        | 51086024121 | **Todo en verde**: seguridad, backend (568 pruebas, 97,27 %), frontend (web 96,58 % de sentencias y 86,90 % de ramas; presupuesto de tamaño correcto), Producción y E2E en Chromium, Firefox y **WebKit** (55 de 55 y, sobre la web de producción con la CSP vigilada, 45 de 45 en cada uno; copia restaurada con 86 tablas iguales)                                                                                                                                                                                                                                                                                                        |
| `4f5cfa1`        | 51086024091 | App móvil: **Android, 8 de 8 flujos** (PSS con el visor: app 134 MB y WebView 75 MB con el modelo ficticio; app 193 MB y WebView 213 MB con el cuerpo humano). **iOS no llegó a ejecutarse**: GitHub no consiguió un ejecutor de macOS arm64 (`macos-26`) en 15 minutos («not acquired… due to capacity constraints»), tampoco en el único relanzamiento permitido                                                                                                                                                                                                                                                                          |
| `d71295f`        | 51096960935 | **Todo en verde** (solo documentación)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `d71295f`        | 51096960941 | Android, 8 de 8. iOS, otra vez sin ejecutor de macOS (capacidad de GitHub)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `67cb216`        | 51108627758 | Demostración pública: **el trabajo nuevo pasa a la primera** (instalador completo, 9 de 9 E2E por HTTPS con la CSP vigilada y reinicio: 9 cuentas antes, 7 después), y backend, frontend, Producción y E2E en verde. **Seguridad en rojo**: gitleaks marcó tres valores FICTICIOS de `tests/core/test_demo.py` (la clave de pagos simulados del entorno de prueba y dos contraseñas del responsable); se añaden por su texto exacto a la excepción de `.gitleaks.toml` en el commit siguiente (el historial no se reescribe)                                                                                                                |
| `67cb216`        | 51108627749 | Android, 8 de 8. iOS, sin ejecutor de macOS (capacidad de GitHub, quinto intento del día)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `ca9016b`        | 51115899917 | **Todo en verde**: Seguridad (gitleaks y shellcheck), backend (580 pruebas, 97,28 %), frontend, Producción, **Demostración pública** (instalador, 9 de 9 E2E por HTTPS con la CSP vigilada y reinicio) y E2E en Chromium, Firefox y WebKit (55 de 55 y 45 de 45 sobre la web de producción en cada uno; copia restaurada con 86 tablas iguales)                                                                                                                                                                                                                                                                                             |
| `ca9016b`        | 51115900760 | App móvil: **Android, 8 de 8** (PSS con el visor: app 121 MB y WebView 75 MB con el modelo ficticio; app 190 MB y WebView 215 MB con el cuerpo humano). **iOS, 7 de 8** (por fin con ejecutor): falló «Reconexión y sincronización». La app sí renovó la sesión y sincronizó (el backend registra las dos peticiones con `200`), pero en un ejecutor muy lento el plan llegó durante el toque y «Cerrar sesión» ocupó el sitio de «Descargas sin conexión» (hallazgo 14; corregido en el commit siguiente)                                                                                                                                  |
| `93a2765`        | 51131532896 | **Todo en verde** (el commit que se fusionó)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `93a2765`        | 51131533005 | App móvil: **Android, 8 de 8** e **iOS, 8 de 8** (RSS con el visor en iOS: app 255 MB y WebKit 233 MB con el modelo ficticio; app 233 MB y WebKit 312 MB con el cuerpo humano)                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `69b23eb` (main) | 51141533453 | Todo en verde salvo **Seguridad**: sus comprobaciones pasaron, pero al terminar `actions/setup-node@v5` intentó guardar su caché automática de pnpm (sin aciertos en `main`) y ese trabajo no instala nada, así que el almacén no existía. Se desactiva esa caché en el trabajo (`package-manager-cache: false`); el único relanzamiento del trabajo en `main` pasó y su CI quedó **en verde**                                                                                                                                                                                                                                              |
| `69b23eb` (main) | 51141533521 | App móvil: **Android, 8 de 8**. iOS no llegó a ejecutarse: GitHub no consiguió un ejecutor de macOS (capacidad); es el mismo árbol que pasó iOS, 8 de 8, en `93a2765`                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `f8a4e3b`        | 51143329883 | **Todo en verde**, con las 125 pruebas de la app (confirmación al cerrar la sesión y sitio reservado del plan)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `f8a4e3b`        | 51143334348 | App móvil: **Android, 8 de 8** e **iOS, 8 de 8**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `27030ba`        | 51147274460 | **Todo en verde**; Seguridad ya sin la caché automática de `setup-node`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |

## Hallazgos

Problemas encontrados y corregidos al probar la producción de verdad:

1. **`DJANGO_ADMIN_URL` vacía montaba la administración en la raíz**: su vista final
   redirigía cualquier ruta, también la API y la salud, al inicio de sesión (`302`). Ahora vacía
   equivale a `admin/`, con prueba.
2. **`X-Request-ID` faltaba en las redirecciones a HTTPS**: el middleware iba después de
   `SecurityMiddleware`; ahora es el primero.
3. **Los `.glb` salían como `application/octet-stream`** de Nginx (lo detectó la E2E del visor):
   ahora `model/gltf-binary`.
4. **El `401` de la web sin sesión** ensuciaba la consola (Lighthouse lo penalizaba) y los
   registros: resuelto con el indicador de sesión, como preveía el ADR 0004.
5. **`robots.txt` devolvía `index.html`** (vuelta de la SPA): ahora existe.
6. **Salto del pie en `/plans`** (CLS 0,192) mientras cargaban los planes: ahora se reserva el
   sitio (CLS 0).
7. **DRF limita por IP a los visitantes con los dos límites** (`anon` y `user`): no es un
   error, pero importa con universidades detrás de una sola IP; documentado.
8. **`sentry-sdk` 2.x avisaba de que `send_default_pii` desaparece**: se pasó a 3.1 con
   `data_collection` estricto.
9. **El build de la web en Docker fallaba** por la suma del `.pnpmfile.cjs` en el lockfile: se
   incluye en el contexto.
10. **La prueba del script de arranque** seguía buscándolo en línea en `index.html`: ahora carga
    el archivo y además falla si vuelve a aparecer un script en línea.
11. **La CSP en WebKit y las capturas de Playwright** (CI de `d675c67`): en WebKit, Playwright
    inserta `<style>body {}</style>` antes de cada captura para sincronizar las animaciones
    (comprobado en su código, versión 1.65.2) y WebKit le aplica la CSP de la página: las tres
    pruebas que comparan capturas del lienzo fallaban por un estilo que no es de la aplicación.
    El guardián cuenta ahora esos estilos uno a uno y solo disculpa ese número exacto; cualquier
    otro `<style>` o infracción sigue haciendo fallar la prueba (comprobado con dos casos
    temporales: el estilo de Playwright se disculpa y uno de la aplicación falla con su texto).

## Cambios de plan y decisiones

- ADR 0051 a 0054 (aceptados): artefactos independientes del proveedor, dos imágenes,
  observabilidad propia con Sentry opcional y copias cifradas con age en otra cuenta.
- **No se escribe todavía el flujo de despliegue continuo**: necesita el registro de imágenes y
  las credenciales del proveedor; sus pasos están en DEPLOYMENT.
- **No se activan Dependabot ni Renovate**: abren solicitudes de cambios por sí solos; queda
  como decisión del responsable.
- **No se hizo la comprobación automática de licencias** en la CI (propuesta de LICENSING): la
  CI audita vulnerabilidades, no licencias. Queda pendiente.
- **Aviso alto aceptado** en `pnpm audit`: `plist` (GHSA-rwwr-mcmf-whxp), solo en la
  preparación del proyecto nativo con archivos del repositorio; se revisa al actualizar Expo.

## Decisiones pendientes del responsable del proyecto

1. Proveedores (contenedores, PostgreSQL, Redis, almacenamiento, CDN), dominio y cuentas, con
   la [matriz de requisitos](../DEPLOYMENT.md#elegir-los-proveedores).
2. Secretos: Django, base de datos, Resend (y verificar su dominio), almacenamiento y, si se
   quiere, Sentry.
3. Par de claves de age y almacenamiento de las copias en otra cuenta; monitor de
   disponibilidad y conservación de los registros.
4. Autorizar el flujo de despliegue continuo con el proveedor elegido.
5. Precarga HSTS (difícil de revertir), Dependabot o Renovate, y prueba de penetración externa.
6. Lo que ya estaba pendiente para lanzar: revisión académica del contenido real, revisión legal
   de las licencias (SA) y política de privacidad, proveedor de pagos y precios, cuentas de las
   tiendas de aplicaciones.

## Limitaciones de la verificación

- **No hay proveedor real**: el despliegue se probó con el compose de producción en local y en
  la CI, con secretos ficticios, sin CDN ni TLS reales (simulados con `X-Forwarded-Proto`).
- **La carga se midió en una sola máquina de 4 vCPU** con el generador de carga en la misma
  máquina: sirve como línea base, no como capacidad del servidor que se contrate.
- **Lighthouse** usa un móvil simulado y la web de producción delante del backend de
  desarrollo.
- **Firefox y WebKit** no se pueden ejecutar en el entorno local (el proxy bloquea su descarga):
  la pasada de la CSP en esos dos navegadores solo se comprueba en la CI.
- **iOS sin ejecutar en la CI de esta fase**: GitHub no asignó ningún ejecutor de macOS arm64
  en tres intentos (capacidad); Android sí pasa los 8 flujos ([Estado de la CI](#estado-de-la-ci)).
- Los scripts de shell no pasan por shellcheck (no está instalado en el entorno ni en la CI);
  se ejecutaron de principio a fin en local y la CI los ejecuta en cada envío.

## Siguiente paso

Para enseñarlo: crear el servidor y pegar el comando de instalación de [DEMO](../DEMO.md).

Revisión de la fase por el responsable y sus decisiones para el lanzamiento (proveedores,
cuentas y secretos). Con ellas: escribir el flujo de despliegue, desplegar en _staging_, hacer
el primer simulacro de restauración y la prueba de penetración, y desplegar en producción.

## Estado de la CI

- **CI principal de `4f5cfa1`: todo en verde**, incluidos los trabajos nuevos «Producción» y
  «Seguridad» y la pasada de las E2E sobre la web de producción con la CSP vigilada en los tres
  navegadores.
- **App móvil**: Android pasa los 8 flujos con el backend de esta fase. **iOS queda sin
  verificar en esta fase** por falta de capacidad de los ejecutores de macOS de GitHub (tres
  intentos sin ejecutor, el último en el único relanzamiento permitido). No es un fallo del
  código: la app no cambia en la Fase 10 y Android recorre el mismo backend. Hay que relanzar el
  trabajo de iOS cuando GitHub tenga capacidad (decisión pendiente; no se cambia la etiqueta
  `macos-26` del ADR 0044 sin autorización).
- El commit de este informe solo cambia la documentación y vuelve a lanzar las dos ejecuciones.
