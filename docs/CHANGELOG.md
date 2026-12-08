# Registro de cambios

Formato basado en [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/) y
[versionado semántico](https://semver.org/lang/es/). La versión del contrato de la API
(`1.0.0`) se versiona por separado ([API_SPECIFICATION](API_SPECIFICATION.md)).

## [Sin publicar]

Nada todavía. La Fase 3 empezará cuando se autorice.

## [0.2.0] - 2026-12-08

Fase 2 (Modelo anatómico): base de conocimiento preparada para todos los sistemas.
Contrato de la API 1.1.0. **No incluye contenido anatómico real.**

### Añadido

- Módulo `anatomy`:
  - catálogos del documento maestro: 15 sistemas, 24 regiones jerárquicas, 13 disciplinas
    y 16 tipos de relación con su inverso;
  - estructuras con código `AL-000001`, nombres en español, inglés y latín, sistemas y
    regiones, jerarquía sin ciclos, identificadores TA2/FMA, detalles por tipo, accidentes,
    variantes y citas;
  - relaciones tipadas con calificadores, accidentes y contexto;
  - flujo editorial con cuatro ojos, versiones inmutables y modelo de lectura publicado;
  - reportes de errores.
- Módulo `references`: fuentes bibliográficas verificables (DOI, PMID, ISBN o URL).
- Módulo `assets`:
  - registro de procedencia en base de datos (las 4 fuentes de la Fase 1, en evaluación);
  - activos 3D y sus archivos;
  - mapeo nodo ↔ estructura con lateralidad;
  - manifiesto del visor.
- API pública `/api/v1/anatomy/`: 12 endpoints (catálogos, listado con búsqueda sin tildes
  y filtros, ficha, relaciones desde ambos lados, activos, manifiesto, variantes, reportes).
- Herramienta editorial sobre la administración de Django:
  - acceso por roles;
  - edición solo en borrador;
  - botones de transición con confirmación;
  - auditoría;
  - traducción completa al español.
- Auditoría (`audit_logs`) de cambios, transiciones, roles y eventos de seguridad.
- Detección de reutilización de refresh tokens y purga diaria de tokens caducados (servicio
  `beat` de Celery).
- Comando `seed_fictitious_content` con datos ficticios de desarrollo; producción no permite
  publicarlos.
- Pruebas: 148 del backend (97,56 % de cobertura), incluida una prueba de concurrencia real,
  y 5 de extremo a extremo.
- Documentación:
  - ADR 0011-0017;
  - guía editorial;
  - modelo anatómico implementado;
  - informe de la Fase 2.

### Cambiado

- Los errores 404 que lanza Django dentro de la API usan el formato uniforme y el mensaje
  traducido, sin nombres de modelos internos.
- Los campos URL de la administración asumen `https` (comportamiento de Django 6).
- El restablecimiento de la contraseña y la verificación del correo pasan de la Fase 2 a la
  Fase 5 ([SECURITY](SECURITY.md#pendientes)).

## [0.1.0] - 2026-12-08

Fase 1 (Fundamentos): infraestructura local funcional. **No incluye contenido anatómico.**

### Añadido

- Monorepositorio con pnpm 10, Node 24 LTS, TypeScript 6 en modo estricto, Prettier,
  EditorConfig, `.gitattributes` y configuración de VS Code.
- Backend Django 5.2 LTS + DRF como monolito modular:
  - `core`: estado del servicio (`/api/v1/health/`), formato uniforme de errores,
    paginación y tarea de Celery de comprobación.
  - `accounts`: usuarios con correo como identificador, roles en tablas (`roles`,
    `user_roles`) y permisos por rol en el backend.
  - Autenticación JWT: registro, inicio y cierre de sesión y renovación con rotación; el
    refresh token va en una cookie `httpOnly` y hay protección CSRF por cabecera.
  - Ajustes por entorno (desarrollo, pruebas y producción), Argon2, límites de peticiones,
    traducción al español y OpenAPI con Swagger.
- `@anatomy-lab/api-client`: tipos generados desde el esquema OpenAPI y cliente tipado.
- Aplicación web React 19 + Vite 8 + Tailwind 4:
  - Portada, registro, inicio de sesión, panel y estado del sistema.
  - Modo oscuro y claro, español e inglés y sesión renovada de forma transparente.
- Docker Compose con PostgreSQL 17, Redis 7, API, worker de Celery y web, todos con
  comprobación de salud.
- Pruebas: 55 del backend, 99 de la web (incluido el contraste de los colores), 3 del
  cliente y 3 de extremo a extremo con Playwright.
- Integración continua en GitHub Actions (backend, frontend y E2E).
- Scripts de verificación del entorno para Windows (`.ps1`) y para Linux, macOS y WSL
  (`.sh`).
- Plan de la aplicación móvil (`apps/mobile/README.md`).
- Documentación:
  - Los 14 documentos obligatorios, 10 ADR y el análisis inicial.
  - La guía de instalación en Windows 11, el registro de procedencia y el informe de la
    Fase 1.

### Corregido (durante la fase)

- Los parámetros `?next=` con caracteres de control ya no permiten una redirección abierta.
- Volver a la página pedida tras iniciar sesión ahora funciona aunque el formulario ya no
  esté visible.
- La suite del backend usa siempre los ajustes de prueba, aunque Docker defina
  `DJANGO_SETTINGS_MODULE`.
- La cabecera se adapta al móvil sin ocupar tres filas.
- Contraste WCAG AA:
  - Texto de las insignias de éxito.
  - Color de acento.
  - Borde de los campos de formulario (nuevo token `border-strong`).
