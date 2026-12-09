# Guía de contribución

> Cómo trabajar en ANATOMY LAB 3D. Instalación: [LOCAL_DEVELOPMENT](setup/LOCAL_DEVELOPMENT.md).

## Flujo de trabajo

1. Crea una rama desde `main`: `feature/<tema>`, `fix/<tema>` o `docs/<tema>`.
2. Haz cambios pequeños y coherentes, con pruebas y documentación.
3. Ejecuta las comprobaciones locales (sección [Antes de abrir una PR](#antes-de-abrir-una-pr)).
4. Abre una pull request; la integración continua debe pasar y otra persona la revisa.
5. No se avanza a otra fase con errores críticos abiertos en la actual.

### Mensajes de commit

[Conventional Commits](https://www.conventionalcommits.org/es/) con la descripción en
español:

```text
<tipo>(<ámbito>): <descripción en imperativo o nominal, sin punto final>
```

- Tipos: `feat`, `fix`, `docs`, `test`, `build`, `ci`, `refactor`, `perf`, `chore`.
- Ámbitos habituales: `backend`, `web`, `api-client`, `e2e`, `docker`, `mobile`.
- Ejemplo: `fix(backend): forzar los ajustes de prueba aunque DJANGO_SETTINGS_MODULE esté definido`.

## Definición de terminado

Una tarea se entrega con los 13 puntos de la metodología del documento maestro
(sección 23): objetivo, descripción técnica, archivos creados, archivos modificados,
dependencias, comandos exactos, código completo, explicación, pruebas, resultado esperado,
posibles errores, cómo verificar y documentación actualizada.

No se considera terminada (sección 19) hasta verificar que funciona, que no rompe otras
funciones, que usa datos correctos, que responde ante errores, que tiene los permisos
adecuados, que es adaptable cuando corresponde, que está documentada y que tiene pruebas
relevantes. **No se afirma que una prueba pasó si no se ejecutó.**

## Estilo de código

| Ámbito          | Herramientas y reglas                                                                  |
| --------------- | -------------------------------------------------------------------------------------- |
| TypeScript      | Modo estricto (`tsconfig.base.json`); ESLint sin avisos (`--max-warnings 0`); Prettier |
| Python          | Ruff (lint y formato, línea de 100); tipado en las firmas públicas                     |
| Formato general | EditorConfig; LF salvo en `.ps1`, `.bat` y `.cmd` (CRLF)                               |

Reglas del documento maestro que se aplican en la revisión:

- Nada de componentes gigantes: una responsabilidad por archivo y por módulo.
- Sin lógica duplicada ni lógica de negocio en las vistas (va en `services.py`).
- Nada que deba venir de la base de datos escrito en el código.
- Ninguna dependencia nueva sin justificación (anótala en la PR o en un ADR).
- Ningún botón decorativo en lugar de una funcionalidad real.
- Sin pseudocódigo en lugar de la implementación pedida.
- Textos de interfaz siempre en `apps/web/src/i18n/messages/`.

### Visor 3D (`packages/viewer-core`)

- El núcleo **no importa React** ni toca el DOM directamente: lo que depende del navegador
  (controles de cámara, analizador glTF, `fetch`, reloj, renderer) se inyecta y vive en
  `src/adapters/` (ADR 0018).
- Cada componente nuevo lleva pruebas en Node (`test/`) y el umbral de cobertura es el mismo
  que el de la web. Usa los dobles de `test/helpers.ts` (modelo, manifiesto, controles y
  renderer ficticios).
- En la web, `ViewerCanvas.tsx` es el único archivo que importa React Three Fiber. Las
  pruebas de componentes usan el núcleo real con `FakeViewerCanvas` (`src/test/viewer.tsx`).
- Ninguna operación modifica la geometría de un modelo: ocultar, disecar y cortar son estados
  de visibilidad o de material.
- No se fijan objetivos de FPS en el código ni en la documentación sin mediciones del
  [protocolo](performance/MEASUREMENT_PROTOCOL.md).

## Dependencias de Python

Las dependencias directas se declaran en `apps/backend/requirements/*.in` y se fijan en los
`.txt` con [uv](https://docs.astral.sh/uv/). Desde `apps/backend`, en este orden (dev y prod
dependen de `base.txt`):

```bash
uv pip compile --universal --python-version 3.13 --no-header --annotation-style line requirements/base.in -o requirements/base.txt
uv pip compile --universal --python-version 3.13 --no-header --annotation-style line requirements/dev.in -o requirements/dev.txt
uv pip compile --universal --python-version 3.13 --no-header --annotation-style line requirements/prod.in -o requirements/prod.txt
```

Para actualizar un paquete concreto, añade `--upgrade-package <nombre>`. Después reconstruye
la imagen (`docker compose build backend worker`) o reinstala en el entorno virtual
(`pip install -r requirements/dev.txt`).

## Dependencias de JavaScript

```bash
pnpm --filter @anatomy-lab/web add <paquete>       # dependencia de ejecución
pnpm --filter @anatomy-lab/web add -D <paquete>    # herramienta de desarrollo
```

`pnpm-lock.yaml` se sube siempre; la CI instala con `--frozen-lockfile`. Revisa la licencia de
toda dependencia nueva que se distribuya (`pnpm licenses list --prod`) y anótala en
[LICENSING](LICENSING.md).

## Contrato de la API

Si cambias vistas, serializadores o rutas del backend, regenera el esquema OpenAPI y los
tipos ([API_SPECIFICATION](API_SPECIFICATION.md#regenerar-el-contrato)) y sube ambos en el
mismo commit. La CI falla si no coinciden con el código.

## Migraciones

```bash
docker compose exec backend python manage.py makemigrations <módulo>
docker compose exec backend python manage.py migrate
```

Revisa cada migración generada. Las migraciones de datos deben ser reversibles e
idempotentes. La CI comprueba que no falte ninguna (`makemigrations --check --dry-run`).

## Traducciones

**Backend** (mensajes de la API, fuente en inglés). Requiere GNU gettext, incluido en la
imagen de Docker del backend:

```bash
docker compose exec backend python manage.py makemessages -l es --no-location --ignore=.venv
# Traduce los msgstr nuevos en apps/backend/locale/es/LC_MESSAGES/django.po
docker compose exec backend python manage.py compilemessages -l es --ignore=.venv
```

Sube el `.po` y el `.mo`. (`--ignore=.venv` evita recorrer un entorno virtual del modo
híbrido creado dentro de `apps/backend`.)

**Web:** añade la clave en `apps/web/src/i18n/messages/es.ts` y su traducción en `en.ts`.
El tipo `Messages` obliga a que ambos idiomas tengan las mismas claves y `t()` solo acepta
claves existentes.

## Documentación y decisiones

- Actualiza los documentos afectados en el mismo cambio y añade una entrada en
  [CHANGELOG](CHANGELOG.md).
- Toda decisión relevante se registra como ADR en [decisions/](decisions/README.md) con
  Problema, Alternativas, Decisión, Justificación y Consecuencias.

## Contenido anatómico

El contenido se crea, revisa y publica en la administración editorial, siguiendo la
[guía editorial](anatomy/EDITORIAL_GUIDE.md). Para desarrollar con datos de ejemplo usa
`seed_fictitious_content` (solo datos ficticios).

- No se inventan datos ni nombres anatómicos. Toda afirmación lleva una referencia
  verificable.
- El contenido pasa el flujo editorial con revisión humana especializada; la IA no lo
  certifica. Lo generado o asistido por IA es una **propuesta** hasta que lo revisa el revisor
  académico ([ADR 0025](decisions/0025-proceso-de-revision-academica.md)); las propuestas nuevas
  se añaden al [registro de revisión académica](anatomy/ACADEMIC_REVIEW.md).
- Los datos de prueba se marcan como ficticios (`[FICTICIO]`, `example.com`) y nunca se
  presentan como contenido validado.
- Ningún material de terceros sin entrada aprobada en el
  [registro de procedencia](licensing/PROVENANCE_REGISTER.md).
- **Modelos 3D:** no se suben modelos descargados. El único modelo versionado es el ficticio
  de `apps/web/dev-assets/`, generado por `tools/asset-pipeline`. Si cambias el generador,
  regenera los GLB y sus metadatos (`generate:fictitious`) y sube ambos: una prueba comprueba
  que coinciden.

## Seguridad

- Nunca subas secretos: `.env` está ignorado por git; usa `.env.example` como plantilla.
- No uses datos personales reales en pruebas ni capturas.
- Vulnerabilidades: por canal privado ([SECURITY](SECURITY.md#notificar-una-vulnerabilidad)).

## Integración y fusión

Decisión del responsable del proyecto (9-12-2026): el trabajo llega a `main` mediante una pull
request que ejecuta la CI de GitHub Actions. **No se fusiona automáticamente.** Antes de pedir
la aprobación de la fusión hay que revisar los resultados, corregir los fallos y documentar las
limitaciones ([TESTING](TESTING.md#integración-continua)). La fusión la aprueba el responsable.

## Antes de abrir una PR

```bash
pnpm verify                                   # formato, lint, tipos, pruebas y build (JavaScript)
docker compose exec backend ruff check .
docker compose exec backend ruff format --check .
docker compose exec backend python manage.py check --fail-level WARNING
docker compose exec backend python manage.py makemigrations --check --dry-run
docker compose exec backend pytest --cov
pnpm --filter @anatomy-lab/web test:coverage
pnpm --filter @anatomy-lab/viewer-core test:coverage
docker compose exec backend python manage.py seed_fictitious_content   # una vez, para el visor
pnpm e2e                                      # con el stack levantado
```
