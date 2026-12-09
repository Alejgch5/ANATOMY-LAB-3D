# Informe de la Fase 2: Modelo anatómico

> Fecha: 8 de diciembre de 2026. Entregable del documento maestro: **base de conocimiento
> anatómico preparada para todos los sistemas**. Estructura según la metodología
> obligatoria (sección 23). Las cifras proceden de la última ejecución completa en el
> entorno de desarrollo (Linux).

## Resumen

| Elemento (sección 22) | Resultado                                                                                                        | Verificación                                                |
| --------------------- | ---------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| Sistemas              | 15 sistemas sembrados, editables por los editores                                                                | Pruebas de catálogo y API                                   |
| Regiones              | 24 regiones con jerarquía provisional                                                                            | Pruebas de catálogo, filtro con subregiones                 |
| Estructuras           | Entidad central con código legible, tipo, capa 3D, nivel de precisión, textos y estado editorial                 | Pruebas de modelo, flujo y API                              |
| Relaciones            | 16 tipos canónicos (los 20 del documento maestro, más las vistas inversas), calificadores, accidentes y contexto | Pruebas de restricciones, reglas y vistas desde ambos lados |
| Terminología          | Nombres por idioma (es, en, la) y tipo, con fuente terminológica                                                 | Pruebas de unicidad y de búsqueda sin tildes                |
| Fichas                | Detalles por tipo, accidentes, variantes y ficha pública completa                                                | Pruebas de instantánea y de la ficha                        |
| Referencias           | Fuentes verificables y citas por unidad o elemento                                                               | Pruebas de validación y de publicación                      |
| Modelos 3D            | Registro de procedencia, activos, archivos, mapeo nodo ↔ estructura, manifiesto                                  | Pruebas de aprobación, manifiesto y API                     |
| Identificadores       | UUID, código `AL-000001` e identificadores TA2/FMA                                                               | Pruebas de secuencia y unicidad                             |

## 1. Objetivo

Construir una base de conocimiento anatómico que pueda representar todos los sistemas, con
un flujo editorial que garantice que nada se publica sin fuentes verificables y sin la
revisión de otra persona. Sobre ella trabajarán el motor 3D (Fase 3) y la integración
(Fase 4).

## 2. Descripción técnica

- **Modelo** (`apps/anatomy`, `apps/references`, `apps/assets`): 34 tablas nuevas, entre
  ellas las 17 anatómicas de la sección 10. Ver [DATABASE](../DATABASE.md) y
  [ANATOMY_DATA_MODEL](../ANATOMY_DATA_MODEL.md).
- **Flujo editorial**:
  - estados y acciones comunes en `apps/core/editorial.py`;
  - servicios con bloqueo de fila, cuatro ojos y validaciones;
  - versiones en `content_versions` y modelo de lectura publicado (ADR 0012).
- **Herramienta editorial**: administración de Django por roles, editable solo en
  borrador, con botones de transición, auditoría y traducción completa (ADR 0011).
- **API pública** `/api/v1/anatomy/`: 12 endpoints de lectura del contenido publicado y
  reportes de errores (ADR 0016).
- **Seguridad**:
  - auditoría (`audit_logs`);
  - detección de reutilización de refresh tokens (ADR 0017);
  - purga diaria con Celery beat;
  - protección contra la escalada de privilegios en la administración.
- **Datos ficticios**: `is_fictitious` en todas las unidades, comando
  `seed_fictitious_content` y bloqueo en producción.

## 3. Archivos creados

89 archivos nuevos (más este informe). Lista completa: `git show --stat` del commit de la
fase.

| Área                           | Principales                                                                                                                                                                                                                                                                                                                                |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `apps/backend/apps/anatomy`    | `choices.py`, `rules.py`, `models/` (catálogos, estructuras, partes, detalles, relaciones, citas, publicación, reportes), `services/` (instantáneas, proyección, validación, flujo editorial), `api/` (serializadores, filtros, vistas), `admin/`, `urls.py`, migraciones `0001` y `0002_seed_catalogs`, comando `seed_fictitious_content` |
| `apps/backend/apps/assets`     | `choices.py`, `models.py`, `services.py`, `api.py`, `admin.py`, `urls.py`, migraciones `0001` y `0002_seed_provenance`                                                                                                                                                                                                                     |
| `apps/backend/apps/references` | `models.py`, `admin.py`, migración `0001`                                                                                                                                                                                                                                                                                                  |
| `apps/backend/apps/core`       | `models.py` (auditoría), `audit.py`, `editorial.py`, `admin.py`, plantillas de la administración, migración `0001`                                                                                                                                                                                                                         |
| `apps/backend/apps/accounts`   | `tasks.py` (purga de tokens)                                                                                                                                                                                                                                                                                                               |
| `apps/backend/config`          | `admin.py` (sitio por roles), `apps.py`                                                                                                                                                                                                                                                                                                    |
| `apps/backend/tests`           | `anatomy/` (factorías y 6 archivos de pruebas), `assets/` (factorías y 2), `accounts/test_token_security.py`, `core/test_audit.py`                                                                                                                                                                                                         |
| `tests/e2e/specs`              | `anatomy-api.spec.ts`                                                                                                                                                                                                                                                                                                                      |
| `docs`                         | ADR 0011-0017, `anatomy/EDITORIAL_GUIDE.md`, este informe                                                                                                                                                                                                                                                                                  |

## 4. Archivos modificados

- **Backend:**
  - ajustes (apps, flags de contenido ficticio, margen de reutilización, beat, límite de
    reportes, enumeraciones de OpenAPI, versión 0.2.0 y contrato 1.1.0);
  - `config/api_v1.py`, `accounts/tokens.py`, `accounts/admin.py`, `core/exceptions.py`;
  - traducciones (`locale/es`);
  - pruebas existentes (`conftest.py`, salud, infraestructura).
- **Cliente:** esquema OpenAPI, tipos generados y alias de tipos anatómicos.
- **Infraestructura:**
  - `docker-compose.yml` (servicio `beat`);
  - `.env.example`;
  - versiones de los `package.json`;
  - prueba E2E de la portada (versión).
- **Documentación:** los documentos obligatorios afectados (ver sección 13).

## 5. Dependencias

Ninguna dependencia nueva. Se usan `django.contrib.postgres` (incluido en Django), la
extensión `pg_trgm` de PostgreSQL (incluida en la imagen oficial y en los proveedores
administrados habituales) y Celery beat (incluido en Celery).

## 6. Comandos exactos

```bash
docker compose up --build -d --wait
docker compose exec backend python manage.py seed_fictitious_content
docker compose exec backend pytest --cov
pnpm verify
pnpm e2e
```

Las migraciones se aplican solas al arrancar el backend. Herramienta editorial:
<http://localhost:8000/admin/> (cuentas con rol de editor). API: <http://localhost:5173/api/v1/anatomy/structures/>.

## 7. Código

| Pieza                      | Archivo                                                                                                                                    |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Modelos                    | `apps/backend/apps/anatomy/models/*.py`, `apps/backend/apps/assets/models.py`, `apps/backend/apps/references/models.py`                    |
| Reglas de dominio          | `apps/backend/apps/anatomy/rules.py`                                                                                                       |
| Flujo editorial            | `apps/backend/apps/core/editorial.py`, `apps/backend/apps/anatomy/services/editorial.py`                                                   |
| Instantáneas y publicación | `apps/backend/apps/anatomy/services/{snapshots,projection,validation}.py`                                                                  |
| API pública                | `apps/backend/apps/anatomy/api/`, `apps/backend/apps/assets/api.py`                                                                        |
| Administración             | `apps/backend/config/admin.py`, `apps/backend/apps/core/admin.py`, `apps/backend/apps/anatomy/admin/`, `apps/backend/apps/assets/admin.py` |
| Seguridad                  | `apps/backend/apps/accounts/tokens.py`, `apps/backend/apps/accounts/tasks.py`, `apps/backend/apps/core/audit.py`                           |
| Datos ficticios            | `apps/backend/apps/anatomy/management/commands/seed_fictitious_content.py`                                                                 |

## 8. Funcionamiento

1. Un editor crea una estructura en borrador (nombres, sistemas, jerarquía, detalles,
   accidentes, variantes y citas) y la **envía a revisión**. El sistema comprueba los
   requisitos mínimos.
2. **Otra persona** la verifica o pide cambios con una nota. Después se **publica**: se
   guarda una instantánea inmutable y se actualizan las tablas de lectura.
3. La **API pública** solo lee esas tablas. Una relación aparece solo si sus dos extremos
   están publicados y se muestra desde ambos lados (`INNERVATES` / `INNERVATED_BY`).
4. Para corregir lo publicado se **inicia una revisión**: los estudiantes siguen viendo la
   versión anterior hasta que se publique la nueva.
5. Los activos 3D solo se aprueban con procedencia aprobada que permita el uso comercial.
   El **manifiesto** solo incluye nodos verificados de estructuras publicadas.
6. Cada cambio y cada transición quedan en `audit_logs`.

## 9. Pruebas

Ejecutadas el 8 de diciembre de 2026 sobre el estado final del código:

| Comprobación                                                                             | Resultado                                                              |
| ---------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| Backend: `pytest --cov` en el contenedor (PostgreSQL y Redis reales)                     | **148 superadas** (55 de la Fase 1 y 93 nuevas), cobertura **97.56 %** |
| Backend: el mismo conjunto en el anfitrión, con los avisos de obsolescencia como errores | 148 superadas                                                          |
| Prueba de concurrencia (dos rotaciones simultáneas del mismo token)                      | Superada 8 de 8 veces seguidas                                         |
| Backend: Ruff, `check --fail-level WARNING`, `makemigrations --check`                    | Sin incidencias                                                        |
| Contrato: `spectacular --validate --fail-on-warn` y tipos regenerados                    | Sin avisos; contrato 1.1.0                                             |
| Traducciones: `makemessages`, `msgfmt --check-format`, `compilemessages`                 | 0 cadenas sin traducir, 0 dudosas                                      |
| Web: 99 pruebas, ESLint, tipos y build                                                   | Sin incidencias (sin cambios de código en la web)                      |
| Cliente de la API: 3 pruebas                                                             | Superadas                                                              |
| E2E: Playwright sobre Docker Compose                                                     | **5 superadas** (2 nuevas de la API anatómica)                         |
| Stack completo: 6 servicios (db, redis, backend, worker, beat, web)                      | Sanos; beat carga la tarea diaria                                      |

Comprobado también a mano, con datos ficticios, a través del proxy de la web:

- recuentos por sistema y búsqueda sin tildes;
- relaciones desde ambos lados con su tipo inverso;
- ficha con detalle, variante y citas;
- manifiesto con lateralidad;
- filtro por región con subregiones.

Se revisaron además en el navegador el índice, la lista y una ficha publicada de la
herramienta editorial en español.

## 10. Resultado esperado

Con el stack levantado y `seed_fictitious_content` ejecutado:

- la API devuelve 7 estructuras ficticias publicadas, 6 relaciones y un activo con 4 nodos;
- la administración permite a un editor crear y enviar contenido y a otro verificarlo y
  publicarlo;
- nada sin publicar aparece en la API.

## 11. Posibles errores

| Síntoma                                              | Causa                                                             | Solución                                                                             |
| ---------------------------------------------------- | ----------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Al enviar a revisión aparece una lista de requisitos | Faltan nombres, sistema, descripción o citas verificables         | Completar lo indicado ([guía editorial](../anatomy/EDITORIAL_GUIDE.md))              |
| No aparece el botón «Verificar»                      | Quien revisa es quien envió                                       | Debe revisar otra persona (cuatro ojos)                                              |
| No se puede editar una ficha                         | No está en borrador                                               | «Iniciar una revisión» o «Volver a borrador»                                         |
| `seed_fictitious_content` se niega a ejecutarse      | `ANATOMY_ALLOW_FICTITIOUS_CONTENT` desactivado o datos ya creados | Solo en desarrollo; usar `--reset`                                                   |
| Un estudiante pierde todas sus sesiones              | Reutilización de un refresh token fuera del margen                | Comportamiento esperado ante un posible robo (ADR 0017)                              |
| `permission denied to create extension "pg_trgm"`    | El usuario de la base de datos no puede crear extensiones         | Crear la extensión como propietario de la base (habitual en servicios administrados) |

## 12. Cómo verificar que funciona

1. `docker compose up --build -d --wait` y `docker compose ps` (seis servicios en marcha).
2. `docker compose exec backend python manage.py seed_fictitious_content`; anota las
   contraseñas que muestra.
3. Abre <http://localhost:5173/api/v1/anatomy/structures/?search=musculo> y la ficha de la
   estructura que aparece.
4. Entra en <http://localhost:8000/admin/> con la cuenta `editora.ficticia@example.com`,
   inicia una revisión de una estructura, cambia un sinónimo y envíala. Entra con
   `revisor.ficticio@example.com`, verifica y publica. Comprueba el cambio en la API.
5. Ejecuta las pruebas de la sección 6.

## 13. Documentación actualizada

- **Nueva:** ADR [0011-0017](../decisions/README.md),
  [guía editorial](../anatomy/EDITORIAL_GUIDE.md) y este informe.
- **Actualizada:**
  - [ANATOMY_DATA_MODEL](../ANATOMY_DATA_MODEL.md) (de borrador a modelo implementado);
  - [DATABASE](../DATABASE.md), [API_SPECIFICATION](../API_SPECIFICATION.md) y
    [ARCHITECTURE](../ARCHITECTURE.md);
  - [SECURITY](../SECURITY.md) y [TESTING](../TESTING.md);
  - [LICENSING](../LICENSING.md) y el [registro de procedencia](../licensing/PROVENANCE_REGISTER.md);
  - [3D_ENGINE](../3D_ENGINE.md#manifiestos), [DEPLOYMENT](../DEPLOYMENT.md) y
    [ROADMAP](../ROADMAP.md);
  - [CONTRIBUTING](../CONTRIBUTING.md), [LOCAL_DEVELOPMENT](../setup/LOCAL_DEVELOPMENT.md),
    [PROJECT_MASTER](../PROJECT_MASTER.md), [CHANGELOG](../CHANGELOG.md) y el README.

## Hallazgos corregidos durante la fase

| Hallazgo                                                                                                                              | Corrección                                                                          |
| ------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Los 404 de Django dentro de la API devolvían `code: "error"` y el nombre de un modelo interno, sin traducir (lo detectó la nueva E2E) | El manejador convierte las excepciones de Django en las de DRF; prueba de regresión |
| El recuento de estructuras por sistema fallaba por un alias SQL ambiguo                                                               | Alias explícito; prueba de API                                                      |
| Los mensajes de aprobación de procedencia no se extraían para traducir (alias `_gettext`)                                             | `gettext` directo; catálogo completo y comprobado                                   |
| Un mensaje insertaba «Español» con mayúscula en mitad de la frase                                                                     | Mensajes completos por idioma                                                       |
| Una prueba de la administración pasaba sin el mensaje que buscaba (falso positivo)                                                    | Comprueba ahora el mensaje real en español                                          |
| Una prueba dependía del orden de ejecución (las secuencias no se deshacen)                                                            | Comprueba el formato y el orden, no un valor fijo                                   |
| Aviso de obsolescencia de Django 6.0 en los campos URL                                                                                | `assume_scheme="https"` en la administración                                        |
| Los nombres ingleses de los datos ficticios repetían la etiqueta española                                                             | Etiquetas propias en inglés                                                         |

## Cambios de plan

- **Restablecimiento de la contraseña y verificación del correo:** estaban previstos para
  la Fase 2 en [SECURITY](../SECURITY.md#pendientes). Se proponen para la Fase 5 por tres
  motivos: exigen elegir un proveedor de correo, aún no hay usuarios reales y las cuentas de
  los editores las crea un administrador. **Requiere tu aprobación.**

## Propuestas pendientes de confirmación por el revisor anatómico

1. Jerarquía de las regiones (sigue la agrupación del documento maestro).
2. Significado del «nivel de precisión» (hoy: estructura principal, parte o detalle fino).
3. `SUPPLIES` como irrigación, los calificadores y el tipo `ANASTOMOSES_WITH`.
4. Reglas de dominio de las relaciones (`apps/anatomy/rules.py`).
5. Formato del código único (`AL-` y seis cifras).

## Limitaciones de la verificación

1. **Windows 11:** sigue sin ejecutarse en Windows el script `verify-environment.ps1` ni la
   guía de instalación (no hay equipo Windows disponible).
2. **Paso `apt-get` del Dockerfile del backend:** como en la Fase 1, la red del entorno
   bloquea los repositorios de Debian. Se verificó con la variante del Dockerfile sin ese
   paso; el Dockerfile del repositorio no ha cambiado.
3. **GitHub Actions:** la rama ya se sube a GitHub, pero la CI solo se ejecuta en `main` o
   en una pull request. Todos sus pasos se han reproducido en local.
4. **Contenido real:** no se ha cargado ninguno. Hacen falta un revisor anatómico, fuentes
   verificables y la licencia de la terminología.

## Siguiente paso

**Fase 3 (Motor 3D)**, tras tu autorización. Para cargar contenido real (en paralelo):

- identificar al revisor anatómico;
- confirmar las propuestas anteriores;
- aprobar al menos una fuente de modelos 3D en el registro de procedencia.
