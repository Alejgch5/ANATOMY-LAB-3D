# Pruebas

> Estrategia y ejecución de las pruebas. Cifras de la última ejecución completa: cierre de la
> Fase 2, 8 de diciembre de 2026 (Linux, en el entorno de desarrollo del proyecto).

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
| Backend           | pytest, pytest-django, pytest-cov    | 148     | 97.56 %                        | 90 %                                                 |
| Web               | Vitest, React Testing Library, jsdom | 99      | 98 % sentencias, 94.78 % ramas | 90 % sentencias, 85 % ramas, 90 % funciones y líneas |
| Cliente de la API | Vitest                               | 3       | —                              | —                                                    |
| Extremo a extremo | Playwright (Chromium)                | 5       | —                              | —                                                    |

### Backend (`apps/backend/tests`)

| Archivo                                              | Qué cubre                                                                                                                                                                                                                                                                        |
| ---------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `accounts/test_models.py`                            | Catálogo de roles sembrado, normalización y unicidad del correo, asignación de roles, superusuario                                                                                                                                                                               |
| `accounts/test_auth_api.py`                          | Registro, inicio y cierre de sesión, renovación con rotación y lista negra, cookies, CSRF, límites, idioma, cuentas desactivadas o borradas, hash                                                                                                                                |
| `accounts/test_permissions.py`                       | Permisos por rol y obligación de declarar los endpoints públicos                                                                                                                                                                                                                 |
| `accounts/test_token_security.py`                    | Reutilización de refresh tokens (fuera y dentro del margen, tokens falsificados), purga de caducados, tarea programada y **concurrencia real** de dos rotaciones simultáneas                                                                                                     |
| `anatomy/test_models.py`                             | Catálogos del documento maestro, tipos de relación, regiones sin ciclos, nombres únicos, jerarquía sin ciclos, restricciones de relaciones (autorrelación, calificadores, simétricas, duplicados, reglas de dominio, accidentes), detalles por tipo, citas, prevalencia, fuentes |
| `anatomy/test_editorial_workflow.py`                 | Estados, permisos, cuatro ojos, notas obligatorias, versiones, proyección publicada, revisiones que no se filtran, retirada y reactivación, bloqueo de datos ficticios, fuentes verificables y reales                                                                            |
| `anatomy/test_public_api.py`                         | Catálogos con recuentos, listado solo publicado, filtros, búsqueda sin tildes, ficha, relaciones desde ambos lados, relaciones ocultas, variantes, reportes (permisos, validación, límite), 404 en formato uniforme                                                              |
| `anatomy/test_admin.py`                              | Acceso por roles sin `is_staff`, edición solo en borrador, botones según rol y cuatro ojos, confirmación de transiciones, borrado, auditoría, roles concedidos, escalada de privilegios, procedencia, verificación masiva de nodos                                               |
| `anatomy/test_admin_editing.py`                      | Edición real con tablas en línea, borrado auditado, aprobación y retirada de activos, invalidación de mapeos, resolución de reportes                                                                                                                                             |
| `anatomy/test_seed_command.py`                       | Datos ficticios publicados y rechazo donde no se permiten                                                                                                                                                                                                                        |
| `assets/test_assets.py`, `assets/test_assets_api.py` | Registro sembrado, aprobación de procedencia (solo administradores, 10 pasos), activos (procedencia aprobada y comercial, archivos), retirada en cascada, manifiesto, API pública de activos                                                                                     |
| `core/test_health.py`                                | Estado con PostgreSQL y Redis reales y respuestas 503 ante fallos                                                                                                                                                                                                                |
| `core/test_errors.py`                                | Formato uniforme en 404, 405 y 500 (sin detalles internos), límite de paginación                                                                                                                                                                                                 |
| `core/test_audit.py`                                 | Auditoría: secretos ocultos y valores acotados                                                                                                                                                                                                                                   |
| `core/test_infrastructure.py`                        | Ajustes de prueba activos, tarea de Celery, esquema OpenAPI válido y completo, Swagger, administración, validaciones de los ajustes de producción y `check --deploy`                                                                                                             |

`pyproject.toml` fuerza `--ds=config.settings.test` porque `DJANGO_SETTINGS_MODULE`
(definida en Docker) tendría prioridad; una prueba lo vigila.

Los datos de prueba del módulo anatómico salen de `tests/anatomy/factories.py` y
`tests/assets/factories.py`: siempre llevan `[FICTICIO]` e `is_fictitious`. Las secuencias
de PostgreSQL no se deshacen entre pruebas, así que ninguna prueba depende de un código
concreto (`AL-…`, `PRV-…`).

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
4. Los catálogos anatómicos son públicos y proceden de la base de datos (a través del proxy
   de la web).
5. Solo se sirve contenido publicado; los 404 siguen el formato uniforme; reportar exige
   una cuenta.

## Cómo ejecutarlas

```bash
# Backend (stack de Docker en marcha)
docker compose exec backend pytest --cov

# Datos ficticios para probar la API y la administración a mano (solo desarrollo)
docker compose exec backend python manage.py seed_fictitious_content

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

| Pendiente                                                              | Fase                         |
| ---------------------------------------------------------------------- | ---------------------------- |
| Auditoría de accesibilidad automática (axe) en las E2E                 | 4                            |
| Pruebas de los gestores del visor y regresión visual de escenas 3D     | 3                            |
| Mediciones de rendimiento en dispositivos reales (FPS, carga, memoria) | 3-4                          |
| Pruebas en Android e iOS, memoria e interacción táctil                 | 7                            |
| Pruebas de carga de la API                                             | 10                           |
| Ejecutar `scripts/verify-environment.ps1` en Windows 11                | Cierre de la Fase 1 (equipo) |
