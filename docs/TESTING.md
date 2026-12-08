# Pruebas

> Estrategia y ejecución de las pruebas. Cifras de la última ejecución completa: 8 de
> diciembre de 2026 (Linux, en el entorno de desarrollo del proyecto).

## Principios

- Se prueba el comportamiento observable, no la implementación.
- **Dependencias reales cuando es viable:** el backend se prueba contra PostgreSQL y Redis
  reales, no contra SQLite ni simulaciones.
- En la web, la red se simula en el límite (`fetch`) con respuestas que siguen el contrato
  OpenAPI.
- Las E2E recorren el stack completo (web, API, base de datos y Redis).
- Datos de prueba siempre ficticios (`example.com`, «Ana Ficticia»).
- **Nunca se afirma que una prueba pasó sin haberla ejecutado.**

## Inventario

| Suite             | Herramientas                         | Pruebas | Cobertura                      | Umbral en la CI                                      |
| ----------------- | ------------------------------------ | ------- | ------------------------------ | ---------------------------------------------------- |
| Backend           | pytest, pytest-django, pytest-cov    | 55      | 96.63 %                        | 90 %                                                 |
| Web               | Vitest, React Testing Library, jsdom | 99      | 98 % sentencias, 94.78 % ramas | 90 % sentencias, 85 % ramas, 90 % funciones y líneas |
| Cliente de la API | Vitest                               | 3       | —                              | —                                                    |
| Extremo a extremo | Playwright (Chromium)                | 3       | —                              | —                                                    |

### Backend (`apps/backend/tests`)

| Archivo                        | Qué cubre                                                                                                                                                 |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `accounts/test_models.py`      | Catálogo de roles sembrado, normalización y unicidad del correo, asignación de roles, superusuario                                                        |
| `accounts/test_auth_api.py`    | Registro, inicio y cierre de sesión, renovación con rotación y lista negra, cookies, CSRF, límites, idioma, cuentas desactivadas o borradas, hash         |
| `accounts/test_permissions.py` | Permisos por rol y obligación de declarar los endpoints públicos                                                                                          |
| `core/test_health.py`          | Estado con PostgreSQL y Redis reales y respuestas 503 ante fallos                                                                                         |
| `core/test_errors.py`          | Formato uniforme en 404, 405 y 500 (sin detalles internos), límite de paginación                                                                          |
| `core/test_infrastructure.py`  | Ajustes de prueba activos, tarea de Celery, esquema OpenAPI válido, Swagger, administración, validaciones de los ajustes de producción y `check --deploy` |

`pyproject.toml` fuerza `--ds=config.settings.test` porque `DJANGO_SETTINGS_MODULE`
(definida en Docker) tendría prioridad; una prueba lo vigila.

### Web (`apps/web/src/**/*.test.ts(x)`)

- Utilidades: `src/test/api.ts` (`mockApi`, simulación de `fetch` por `"MÉTODO /ruta/"`,
  falla ante peticiones no previstas) y `src/test/render.tsx` (`renderApp(ruta)` con las
  rutas reales).
- `src/test/setup.ts` reinicia almacenamiento, stores, tema, idioma y caché antes de cada
  prueba.
- Cubre i18n, validaciones, navegación segura, errores, stores, cliente HTTP y renovación de
  sesión, guardas de rutas, páginas de acceso, panel, estado del sistema, cabecera, página de
  error, script anti-parpadeo de `index.html` y **contraste de los tokens de color**
  (`src/styles/contrast.test.ts`).

### Extremo a extremo (`tests/e2e`)

1. La portada carga y el estado del sistema consulta el backend real.
2. El tema y el idioma se aplican y se recuerdan al recargar.
3. Recorrido de la cuenta: registro, sesión que sobrevive a la recarga sin JWT en el
   almacenamiento, atributos de la cookie, cierre de sesión, redirección con `?next=`, error
   con contraseña incorrecta e inicio de sesión correcto.

## Cómo ejecutarlas

```bash
# Backend (stack de Docker en marcha)
docker compose exec backend pytest --cov

# Web y cliente de la API
pnpm test
pnpm --filter @anatomy-lab/web test:coverage

# E2E (stack levantado; instalar el navegador una vez)
pnpm --filter @anatomy-lab/e2e browsers:install
pnpm e2e
```

Variables de las E2E: `E2E_BASE_URL` (por defecto `http://localhost:5173`) y
`E2E_CHROMIUM_EXECUTABLE` (navegador ya instalado, opcional).

## Integración continua

`.github/workflows/ci.yml` se ejecuta en cada push a `main`, en cada pull request y bajo
demanda:

| Trabajo  | Pasos                                                                                                                                                                             |
| -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Backend  | PostgreSQL 17 y Redis 7 como servicios; Ruff (lint y formato); `check --fail-level WARNING`; migraciones pendientes; pytest con cobertura; esquema OpenAPI sin cambios pendientes |
| Frontend | Formato, lint, tipos, tipos de la API sin cambios pendientes, pruebas con cobertura de la web, pruebas del cliente de la API y build                                              |
| E2E      | Tras los dos anteriores: `docker compose up --build --wait`, Playwright y artefactos si falla                                                                                     |

El flujo pasa `actionlint` y todos sus pasos se han reproducido en local, pero **no se ha
ejecutado todavía en GitHub**: se ejecutará al abrir una pull request de la rama de trabajo
hacia `main` (ver el [informe de la Fase 1](reports/PHASE_1_REPORT.md)).

## Pendientes y propuestas

| Pendiente                                                                             | Fase                         |
| ------------------------------------------------------------------------------------- | ---------------------------- |
| Auditoría de accesibilidad automática (axe) en las E2E                                | 4                            |
| Pruebas de los gestores del visor y regresión visual de escenas 3D                    | 3                            |
| Mediciones de rendimiento en dispositivos reales (FPS, carga, memoria)                | 3-4                          |
| Prueba de concurrencia de la rotación de refresh tokens                               | 2                            |
| Pruebas de integridad de datos anatómicos (jerarquías sin ciclos, relaciones válidas) | 2                            |
| Pruebas en Android e iOS, memoria e interacción táctil                                | 7                            |
| Pruebas de carga de la API                                                            | 10                           |
| Ejecutar `scripts/verify-environment.ps1` en Windows 11                               | Cierre de la Fase 1 (equipo) |
