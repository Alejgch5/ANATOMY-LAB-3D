# Informe de la Fase 1: Fundamentos

> Fecha: 8 de diciembre de 2026. Entregable del documento maestro: **infraestructura local
> funcional**. Estructura según la metodología obligatoria (sección 23). Las cifras
> proceden de la última ejecución completa en el entorno de desarrollo (Linux).

## Resumen

| Tarea (sección 24)                                      | Resultado                                                               | Verificación                                                         |
| ------------------------------------------------------- | ----------------------------------------------------------------------- | -------------------------------------------------------------------- |
| 1-5. Verificar herramientas, Node, Python, Git y Docker | `scripts/verify-environment.ps1` (Windows) y `.sh` (Linux, macOS, WSL)  | `.sh` ejecutado; **`.ps1` sin ejecutar** (no hay Windows disponible) |
| 6-7. Monorepositorio y pnpm                             | Espacio de trabajo pnpm 10, Node 24, TypeScript 6 estricto              | `pnpm install`, lint, tipos y build                                  |
| 8. Frontend React + TypeScript                          | `apps/web`                                                              | 99 pruebas, cobertura del 98 %                                       |
| 9. Backend Django                                       | `apps/backend`                                                          | 55 pruebas, cobertura del 96.63 %                                    |
| 10-11. PostgreSQL y Redis                               | PostgreSQL 17.12 y Redis 7.4.12 en Docker                               | Comprobación de salud y pruebas con servicios reales                 |
| 12. Docker Compose                                      | db, redis, backend, worker y web con comprobaciones de salud            | `docker compose up --wait`: los 5 servicios sanos                    |
| 13. Variables de entorno                                | `.env.example` y ajustes por entorno                                    | Pruebas de los ajustes de producción                                 |
| 14. Conexión frontend-backend                           | Proxy de Vite (mismo origen) y cliente tipado                           | E2E sobre el stack completo                                          |
| 15. Endpoints iniciales                                 | Salud, registro, inicio y cierre de sesión, renovación y usuario actual | Pruebas de API y E2E                                                 |
| 16. Pruebas                                             | pytest, Vitest, Playwright y CI                                         | 160 pruebas en verde                                                 |
| 17. Documentar la instalación                           | [LOCAL_DEVELOPMENT](../setup/LOCAL_DEVELOPMENT.md)                      | Procedimiento probado en Linux                                       |

## 1. Objetivo

Poder iniciar frontend, backend, PostgreSQL y Redis correctamente, con autenticación,
estructura de carpetas, pruebas y documentación, como base estable para las Fases 2-10.

## 2. Descripción técnica

- **Backend:** monolito modular Django 5.2 LTS + DRF con dos módulos.
  - `core`: estado del servicio, formato de errores, paginación y tarea de Celery.
  - `accounts`: usuarios con UUID y correo, roles en tablas y JWT con refresh token en
    cookie `httpOnly`.
  - Ajustes por entorno, Argon2, límites de peticiones, traducción al español y OpenAPI.
- **Web:** React 19 + Vite 8 + Tailwind 4, con TanStack Query para datos del servidor y
  Zustand para la sesión y las preferencias.
  - Pantallas: portada, registro, inicio de sesión, panel y estado del sistema.
  - Modo oscuro y claro, español e inglés, accesibilidad AA verificada por prueba.
- **Contrato:** esquema OpenAPI generado por el backend y tipos TypeScript generados
  (`@anatomy-lab/api-client`).
- **Infraestructura:**
  - Docker Compose con cinco servicios y comprobaciones de salud.
  - CI en GitHub Actions con tres trabajos: backend, frontend y E2E.
- Arquitectura: [ARCHITECTURE](../ARCHITECTURE.md). Decisiones: [ADR 0001-0010](../decisions/README.md).

## 3. Archivos creados

169 archivos de código y configuración, más la documentación. Lista completa:
`git ls-files`.

| Área                    | Archivos | Principales                                                                                                                                                                  |
| ----------------------- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Raíz                    | 17       | `package.json`, `pnpm-workspace.yaml`, `docker-compose.yml`, `.env.example`, `.gitattributes`, `.editorconfig`, `tsconfig.base.json`, `.github/workflows/ci.yml`, `.vscode/` |
| `apps/backend`          | 60       | `config/settings/*`, `config/api_v1.py`, `apps/core/*`, `apps/accounts/*`, migraciones, `locale/es`, `requirements/*`, `tests/*`                                             |
| `apps/web`              | 75       | `src/app`, `src/features/*`, `src/components/ui/*`, `src/services/*`, `src/stores/*`, `src/i18n/*`, pruebas                                                                  |
| `packages/api-client`   | 7        | `openapi/schema.yaml`, `src/generated/schema.ts`, `src/index.ts`, `src/errors.ts`                                                                                            |
| `infrastructure/docker` | 2        | Dockerfiles de backend y web                                                                                                                                                 |
| `tests/e2e`             | 5        | `playwright.config.ts`, `specs/*.spec.ts`                                                                                                                                    |
| `scripts`               | 2        | `verify-environment.ps1`, `verify-environment.sh`                                                                                                                            |
| `apps/mobile`           | 1        | `README.md` (plan de la Fase 7)                                                                                                                                              |
| `docs`                  | 29       | 14 documentos obligatorios, 10 ADR y su índice, análisis inicial, guía de instalación, registro de procedencia y este informe                                                |

## 4. Archivos modificados

Solo `README.md`, que en el repositorio inicial contenía únicamente el título.

## 5. Dependencias

- **Herramientas del equipo:** Git, Node.js 24 (fnm), Corepack/pnpm 10, Python 3.13,
  Docker Desktop con WSL2, VS Code y uv (opcional).
- **Paquetes:** fijados en `pnpm-lock.yaml` y `apps/backend/requirements/*.txt`; versiones
  principales en [ARCHITECTURE](../ARCHITECTURE.md#versiones-de-referencia).
- **Licencias:** revisadas, sin bloqueos ([LICENSING](../LICENSING.md#dependencias-de-software)).

## 6. Comandos exactos

Instalación en Windows 11 paso a paso: [LOCAL_DEVELOPMENT](../setup/LOCAL_DEVELOPMENT.md).
Resumen:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\verify-environment.ps1
Copy-Item .env.example .env
docker compose up --build -d --wait
docker compose exec backend python manage.py createsuperuser
pnpm install
pnpm verify
docker compose exec backend pytest --cov
pnpm --filter @anatomy-lab/e2e browsers:install
pnpm e2e
```

## 7. Código

El código completo está en el repositorio. Puntos de entrada:

| Pieza            | Archivo                                                                     |
| ---------------- | --------------------------------------------------------------------------- |
| Rutas de la API  | `apps/backend/config/api_v1.py`                                             |
| Autenticación    | `apps/backend/apps/accounts/{views,tokens,cookies,permissions,services}.py` |
| Errores y salud  | `apps/backend/apps/core/{exceptions,health,views}.py`                       |
| Ajustes          | `apps/backend/config/settings/*.py`                                         |
| Rutas de la web  | `apps/web/src/app/routes.tsx`                                               |
| Sesión de la web | `apps/web/src/services/{session,apiClient,http}.ts`                         |
| Tokens de diseño | `apps/web/src/styles/index.css`                                             |
| Contrato         | `packages/api-client/openapi/schema.yaml`                                   |
| Servicios        | `docker-compose.yml`                                                        |
| CI               | `.github/workflows/ci.yml`                                                  |

## 8. Funcionamiento

1. `docker compose up` arranca PostgreSQL y Redis.
2. Cuando ambos están sanos, arrancan la API (que aplica las migraciones y siembra los
   roles) y el worker.
3. Cuando la API está sana, arranca la web, que instala sus dependencias en volúmenes
   propios.
4. El navegador solo habla con `localhost:5173`: Vite sirve la aplicación y reenvía `/api`
   a Django.
5. Al cargar, la web intenta renovar la sesión con la cookie. Sin sesión recibe un `401`
   esperado y continúa como visitante.
6. Al registrarse o iniciar sesión, recibe un access token (en memoria) y la cookie del
   refresh token.
7. Cada petición autenticada lleva el token. Ante un `401` se renueva una sola vez (también
   entre pestañas) y se repite la petición.
8. Los permisos se comprueban en el backend.

Flujo detallado: [ARCHITECTURE](../ARCHITECTURE.md#flujo-de-sesión).

## 9. Pruebas

Ejecutadas el 8 de diciembre de 2026 sobre el estado final del código:

| Comprobación                                                    | Resultado                                                                               |
| --------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Backend: `pytest --cov` (PostgreSQL y Redis reales)             | **55 superadas**, cobertura **96.63 %** (mínimo 90 %)                                   |
| Backend: `ruff check`, `ruff format --check`                    | Sin incidencias                                                                         |
| Backend: `check --fail-level WARNING`, `makemigrations --check` | Sin incidencias                                                                         |
| Contrato: esquema OpenAPI y tipos regenerados                   | Sin diferencias con lo versionado                                                       |
| Web: `vitest run --coverage`                                    | **99 superadas**; 98 % sentencias, 94.78 % ramas                                        |
| Web: ESLint, `tsc`, `vite build`                                | Sin incidencias                                                                         |
| Cliente de la API: Vitest                                       | **3 superadas**                                                                         |
| E2E: Playwright sobre Docker Compose                            | **3 superadas**                                                                         |
| Contraste WCAG AA de los tokens (70 pares)                      | Sin fallos (incluido en las pruebas de la web)                                          |
| CI: `actionlint`                                                | Sin incidencias                                                                         |
| `scripts/verify-environment.sh`                                 | Ejecutado; avisos esperados del entorno (puertos ocupados por el propio stack, Node 22) |

También se comprobó a mano con `curl` sobre el stack en marcha:

- Registro (`201` con la cookie `HttpOnly`, `SameSite=Strict` y `Path=/api/v1/auth/`).
- Usuario actual.
- Renovación.
- Rechazo sin cabecera CSRF (`403`).
- Cierre de sesión (`204`) e invalidación de la cookie.
- Mensajes en español e inglés.
- Tarea `core.ping` de Celery ejecutada por el worker.

## 10. Resultado esperado

En un equipo preparado según la guía:

- `docker compose up --build -d --wait` termina con los cinco servicios sanos.
- <http://localhost:5173> muestra la portada.
- `/status` muestra PostgreSQL y Redis operativos.
- Se puede crear una cuenta, cerrar sesión e iniciarla de nuevo.
- Todas las pruebas pasan.

## 11. Posibles errores

Ver [Solución de problemas](../setup/LOCAL_DEVELOPMENT.md#9-solución-de-problemas):
puertos ocupados, directiva de ejecución, recarga en caliente en NTFS, Celery en Windows,
finales de línea, rutas largas, alias de Python de Microsoft Store, Docker sin arrancar y
Node sin Corepack.

## 12. Cómo verificar que funciona

1. Ejecuta `scripts/verify-environment.ps1` y corrige cualquier `ERROR`.
2. Levanta el stack y comprueba `docker compose ps` (todo `healthy`).
3. Abre <http://localhost:5173/status>: base de datos y caché en verde.
4. Crea una cuenta en `/register`, recarga la página (la sesión se mantiene) y cierra sesión.
5. Ejecuta las pruebas de la sección 6.

## 13. Documentación actualizada

- Obligatoria: [PROJECT_MASTER](../PROJECT_MASTER.md), [ARCHITECTURE](../ARCHITECTURE.md),
  [DATABASE](../DATABASE.md), [ANATOMY_DATA_MODEL](../ANATOMY_DATA_MODEL.md),
  [3D_ENGINE](../3D_ENGINE.md), [API_SPECIFICATION](../API_SPECIFICATION.md),
  [DESIGN_SYSTEM](../DESIGN_SYSTEM.md), [LICENSING](../LICENSING.md),
  [SECURITY](../SECURITY.md), [ROADMAP](../ROADMAP.md), [CONTRIBUTING](../CONTRIBUTING.md),
  [DEPLOYMENT](../DEPLOYMENT.md), [TESTING](../TESTING.md) y [CHANGELOG](../CHANGELOG.md).
- Decisiones: [ADR 0001-0010](../decisions/README.md).
- Otros: [análisis inicial](../architecture/PHASE_0_ANALYSIS.md),
  [guía de instalación](../setup/LOCAL_DEVELOPMENT.md),
  [registro de procedencia](../licensing/PROVENANCE_REGISTER.md) y
  [plan móvil](../../apps/mobile/README.md).

## Hallazgos corregidos durante la fase

| Hallazgo                                                                                | Corrección                                             |
| --------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| `?next=` con caracteres de control permitía una redirección abierta                     | Normalización con el analizador de URL                 |
| Tras iniciar sesión no se volvía a la página pedida                                     | La redirección pasa a la guarda de rutas               |
| En Docker, pytest usaba los ajustes de desarrollo                                       | `--ds=config.settings.test` y prueba de vigilancia     |
| La cabecera ocupaba tres filas en el móvil                                              | Reorganización de la cabecera                          |
| Contraste insuficiente (insignia de éxito 4.38:1, acento 4.33:1, borde de campos 1.3:1) | Tokens corregidos, `border-strong` y prueba automática |
| El comando documentado para fijar dependencias no reproducía los archivos               | Comando corregido y comprobado                         |

## Limitaciones de la verificación

Lo siguiente **no se ha podido verificar** en el entorno de desarrollo y debe comprobarlo
el equipo:

1. **Windows 11:** no había un equipo Windows disponible. Falta ejecutar
   `scripts/verify-environment.ps1` y seguir la guía de instalación en Windows (`winget`,
   fnm, Docker Desktop con WSL2, modo híbrido con `--pool=solo`).
2. **Paso `apt-get` del Dockerfile del backend** (instala `gettext`): la red del entorno
   bloqueaba los repositorios de Debian. El stack se verificó con una variante equivalente
   del Dockerfile sin ese paso y con el certificado del proxy del entorno; esa variante no
   forma parte del repositorio. Los Dockerfiles del repositorio no se han modificado. Por
   eso `makemessages` y `compilemessages` se probaron fuera de Docker, con gettext del
   sistema.
3. **GitHub Actions:** el flujo pasa `actionlint` y sus pasos se reprodujeron en local, pero
   no se ha ejecutado en GitHub.
4. **Envío al repositorio remoto (resuelto):** durante la fase, GitHub rechazó el `git push`
   con un error 403 porque la integración de GitHub de Claude no tenía acceso al
   repositorio. Tras conceder el acceso, la rama `claude/tender-bell-gp3nvx` se subió el 8
   de diciembre de 2026. La CI se ejecutará al abrir una pull request hacia `main`.

## Decisiones pendientes

Revisor anatómico humano; fuentes de modelos 3D y su revisión legal; licencia de la
terminología en español; proveedores de IA y de pagos; jurisdicción de privacidad; licencia
del repositorio; asignación de fases de los módulos sin fase
([ROADMAP](../ROADMAP.md#módulos-sin-fase-en-el-documento-maestro-propuesta)); migración a
Node 26 antes de abril de 2028. Detalle en [PROJECT_MASTER](../PROJECT_MASTER.md).

## Siguiente paso

**Fase 2 (Modelo anatómico)**, solo tras la autorización del responsable del proyecto y,
idealmente, con un revisor anatómico identificado.
