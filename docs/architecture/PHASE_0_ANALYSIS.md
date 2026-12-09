# Análisis inicial del proyecto (Fase 0)

> Respuesta a la sección 28 del documento maestro («Instrucción final para comenzar»).
> Fecha: diciembre de 2026. Las **propuestas** de este documento están marcadas como tales
> y requieren aprobación antes de aplicarse en fases posteriores.

## 1. Análisis de requisitos

ANATOMY LAB 3D es una plataforma universitaria de anatomía humana en 3D para web, Android
e iOS, con modelo freemium, español como idioma principal e inglés y latín anatómico como
idiomas adicionales. El documento maestro define:

| Bloque                 | Contenido principal                                                                                                                         |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Arquitectura           | Monolito modular (Django + DRF), frontends independientes, monorepositorio, sin microservicios.                                             |
| Conocimiento anatómico | 19 entidades, 15 sistemas, 24 regiones, 13 disciplinas, 20 tipos de relación, terminología trilingüe.                                       |
| Motor 3D               | 20 funciones obligatorias, 13 capas, 16 componentes del visor separados de React, manifiestos de nodos.                                     |
| Módulos funcionales    | 12 módulos (atlas, disección, relaciones, biblioteca, neuroanatomía, radiología, clínica, evaluaciones, aula, seguimiento, tutor, offline). |
| Datos y API            | Más de 40 tablas en tres grupos, API REST `/api/v1/` documentada con OpenAPI.                                                               |
| Usuarios               | 6 roles con permisos aplicados en el backend.                                                                                               |
| Negocio                | FREE, PLUS e INSTITUTION; el contenido fundamental siempre gratuito; sin datos de tarjetas.                                                 |
| Calidad                | Flujo editorial de 5 estados con revisión humana especializada y referencias verificables.                                                  |
| Transversal            | Seguridad, rendimiento medido en dispositivos reales, pruebas, accesibilidad, licencias y documentación.                                    |
| Plan                   | 10 fases incrementales; la Fase 1 entrega la infraestructura local funcional.                                                               |

Principio rector: **la precisión anatómica está por encima de la cantidad de contenido**.

## 2. Contradicciones y ambigüedades detectadas

| #   | Situación                                                                                                                                                                 | Por qué importa                                                                                                                                      | Propuesta                                                                                                                                                                                      |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | Tipos de relación inversos (`INNERVATES`/`INNERVATED_BY`, `SUPERFICIAL_TO`/`DEEP_TO`, `MEDIAL_TO`/`LATERAL_TO`, `ANTERIOR_TO`/`POSTERIOR_TO`, `IRRIGATED_BY`/`SUPPLIES`). | Guardar ambos sentidos duplica datos y permite incoherencias, en contra de «no duplicar información que pueda obtenerse de relaciones normalizadas». | **Propuesta:** guardar un único sentido canónico y un catálogo de tipos que declare su inverso; la API ofrece las dos vistas.                                                                  |
| C2  | `MuscleDetail` incluye origen, inserción, inervación e irrigación, que también son relaciones (`ORIGINATES_FROM`, `INSERTS_INTO`, `INNERVATED_BY`, `IRRIGATED_BY`).       | Dos fuentes de verdad para el mismo hecho anatómico.                                                                                                 | **Propuesta:** los hechos relacionales viven solo en `structure_relationships`; las tablas de detalle guardan atributos propios (p. ej., acción o compartimento).                              |
| C3  | Las relaciones espaciales (`MEDIAL_TO`, `ANTERIOR_TO`...) dependen del contexto (posición anatómica, nivel, región).                                                      | Sin contexto, una relación cierta a un nivel puede ser falsa a otro.                                                                                 | **Propuesta:** calificadores de contexto (región o nivel y nota) en la relación.                                                                                                               |
| C4  | `VISITOR` figura como rol, pero corresponde a un usuario sin cuenta.                                                                                                      | No hay usuario que almacenar.                                                                                                                        | Implementado: es el estado anónimo; no se guarda en `roles`.                                                                                                                                   |
| C5  | Módulos sin fase asignada: Neuroanatomía (05), Radiología (06), Tutor (11), Contenido offline web (12) y notificaciones.                                                  | Riesgo de omitir módulos («No omitas módulos importantes»).                                                                                          | **Propuesta** (pendiente de aprobación, ver [ROADMAP](../ROADMAP.md)): Neuroanatomía y Radiología en las Fases 5 y 6; Tutor tras la Fase 6; offline en la Fase 7; notificaciones en la Fase 8. |
| C6  | La primera demostración funcional (sección 25) requiere el modelo anatómico, el motor 3D y la integración.                                                                | No puede entregarse al cerrar la Fase 1.                                                                                                             | Se entrega al cerrar la Fase 4.                                                                                                                                                                |
| C7  | «Latín anatómico» figura como idioma.                                                                                                                                     | No es un idioma de interfaz, sino terminología.                                                                                                      | Interfaz en español e inglés; el latín se guarda como nombre terminológico de cada estructura.                                                                                                 |
| C8  | `packages/shared-types` y el cliente generado desde OpenAPI pueden solaparse.                                                                                             | Tipos duplicados.                                                                                                                                    | Los tipos de la API se generan en `packages/api-client`; `shared-types` solo para tipos que no sean de la API, cuando existan.                                                                 |
| C9  | Pruebas en iOS con un entorno de desarrollo Windows 11.                                                                                                                   | Compilar para iOS requiere macOS.                                                                                                                    | Usar EAS Build (servicio de Expo) o un Mac en la Fase 7.                                                                                                                                       |
| C10 | El contenido premium puede incluir modelos con licencia CC BY-SA.                                                                                                         | La licencia prohíbe medidas tecnológicas que restrinjan los derechos concedidos.                                                                     | Revisión legal en la Fase 9; nunca DRM sobre material CC BY-SA (ver [LICENSING](../LICENSING.md)).                                                                                             |

## 3. Riesgos técnicos

| Riesgo                                                                                                  | Impacto | Mitigación                                                                                                             |
| ------------------------------------------------------------------------------------------------------- | ------- | ---------------------------------------------------------------------------------------------------------------------- |
| Licencias de modelos 3D (compartir igual, partes NC, atribución)                                        | Alto    | Registro de procedencia antes de incorporar nada; revisión legal; ver [LICENSING](../LICENSING.md).                    |
| Falta de revisores anatómicos humanos                                                                   | Alto    | Identificar revisores antes de publicar contenido (Fase 2); flujo editorial obligatorio.                               |
| Licencia de la terminología en español                                                                  | Alto    | No copiar traducciones protegidas; consultar a sus titulares.                                                          |
| Rendimiento 3D en equipos y móviles de gama media                                                       | Alto    | Perfiles LOW/MEDIUM/HIGH, carga por regiones, LOD, compresión y mediciones reales.                                     |
| Tecnología 3D móvil incierta                                                                            | Alto    | Spike comparativo al inicio de la Fase 7 ([apps/mobile](../../apps/mobile/README.md)).                                 |
| Identificadores estables entre modelos y fichas                                                         | Alto    | Manifiestos y mapeo `asset_structure_map`; códigos FMA/TA como identificadores externos.                               |
| Tamaño de los activos 3D en el repositorio                                                              | Medio   | Binarios en almacenamiento S3 compatible + CDN; fuentes `.blend` fuera de git.                                         |
| Alcance (12 módulos, 3 plataformas) frente a capacidad del equipo                                       | Alto    | Fases incrementales con criterios de aceptación.                                                                       |
| Tutor IA que invente contenido                                                                          | Alto    | Respuestas basadas solo en contenido verificado y con citas; proveedor por decidir.                                    |
| Privacidad de datos de estudiantes                                                                      | Alto    | Minimización de datos, jurisdicción por definir, auditoría (Fase 2).                                                   |
| Pagos                                                                                                   | Medio   | Proveedor externo; nunca datos de tarjetas en la plataforma.                                                           |
| Entorno Windows (finales de línea, eventos de archivos en Docker, rutas largas, directiva de ejecución) | Medio   | `.gitattributes`, sondeo opcional, script de verificación y guía ([LOCAL_DEVELOPMENT](../setup/LOCAL_DEVELOPMENT.md)). |

## 4. Dependencias

- **Entre fases:** 2 (modelo anatómico) → 3 (motor 3D) → 4 (integración y primera demostración)
  → 5 (aprendizaje) → 6 (evaluaciones) → 7 (móvil) → 8 (universidades) → 9 (monetización)
  → 10 (producción).
- **Técnicas:** el contrato OpenAPI alimenta los clientes web y móvil; los manifiestos de
  activos enlazan el visor con la base de datos; el flujo editorial condiciona la publicación.
- **Externas (decisiones del responsable del proyecto):** fuentes de modelos y sus licencias,
  revisor anatómico, proveedor de IA para el tutor, proveedor de pagos, jurisdicción de
  privacidad, licencia del repositorio, alojamiento y dominio, cuentas de Apple y Google
  para publicar la app.

## 5. Confirmación de la arquitectura

Se confirma la arquitectura del documento maestro: monolito modular Django + DRF con
PostgreSQL, Redis y Celery; frontends independientes (React + Vite con Three.js, React
Three Fiber y Drei; React Native + Expo); monorepositorio con pnpm; Docker Compose en local;
GitHub Actions; Cloudflare y almacenamiento S3 compatible en producción. Detalle en
[ARCHITECTURE](../ARCHITECTURE.md).

## 6. Ajustes propuestos y justificados

| #   | Ajuste                                                                                                                       | Estado                                                                                  |
| --- | ---------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| A1  | Contrato OpenAPI exportado por el backend y tipos TypeScript generados (`packages/api-client`).                              | Implementado ([ADR 0006](../decisions/0006-contrato-openapi-cliente-generado.md))       |
| A2  | Sesión web: access token en memoria y refresh token en cookie `httpOnly`.                                                    | Implementado ([ADR 0004](../decisions/0004-jwt-access-en-memoria-refresh-en-cookie.md)) |
| A3  | Roles en tabla (`roles` y `user_roles`); los roles institucionales irán en `memberships`.                                    | Implementado ([ADR 0005](../decisions/0005-roles-en-tablas.md))                         |
| A4  | Formato de error uniforme `{code, detail, errors?}`.                                                                         | Implementado ([ADR 0009](../decisions/0009-formato-uniforme-de-errores.md))             |
| A5  | Relaciones con sentido canónico, catálogo de inversos y calificadores de contexto (C1-C3).                                   | Propuesta para la Fase 2                                                                |
| A6  | Identificadores externos FMA y TA2 para mapear nodos de BodyParts3D y Z-Anatomy.                                             | Propuesta para la Fase 2                                                                |
| A7  | `packages/viewer-core`: núcleo del visor independiente de React, testeable y reutilizable.                                   | Propuesta para la Fase 3                                                                |
| A8  | Activos 3D: binarios en almacenamiento S3 compatible (p. ej., Cloudflare R2) con CDN; fuentes fuera de git; evaluar Git LFS. | Propuesta para las Fases 2-3                                                            |
| A9  | Búsqueda con PostgreSQL (texto completo, `pg_trgm`, `unaccent`) antes que un motor externo.                                  | Propuesta para la Fase 4                                                                |
| A10 | Paquetes compartidos (`design-system`, `validation`, i18n) cuando la app móvil los necesite.                                 | Propuesta para la Fase 7                                                                |
| A11 | Asignación de fases a los módulos sin fase (C5).                                                                             | Propuesta, requiere aprobación                                                          |

## 7. Plan detallado de la Fase 1

| #     | Tarea (sección 24)                                    | Resultado                                                                        | Estado                                                                               |
| ----- | ----------------------------------------------------- | -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| 1-5   | Verificar herramientas, Node.js, Python, Git y Docker | `scripts/verify-environment.ps1` y `.sh`                                         | Hecho (el `.ps1` no se ha podido ejecutar en Windows desde el entorno de desarrollo) |
| 6-7   | Monorepositorio y pnpm                                | Espacio de trabajo pnpm 10, TypeScript estricto, Prettier, EditorConfig, VS Code | Hecho                                                                                |
| 8     | Frontend React + TypeScript                           | `apps/web`                                                                       | Hecho                                                                                |
| 9     | Backend Django                                        | `apps/backend`                                                                   | Hecho                                                                                |
| 10-11 | PostgreSQL y Redis                                    | PostgreSQL 17 y Redis 7 en Docker                                                | Hecho                                                                                |
| 12    | Docker Compose                                        | `docker-compose.yml` (db, redis, backend, worker, web)                           | Hecho                                                                                |
| 13    | Variables de entorno                                  | `.env.example`, ajustes por entorno                                              | Hecho                                                                                |
| 14    | Conexión frontend-backend                             | Proxy de Vite, cliente tipado                                                    | Hecho                                                                                |
| 15    | Endpoints iniciales                                   | Salud, autenticación y usuario actual                                            | Hecho                                                                                |
| 16    | Pruebas                                               | pytest, Vitest, Playwright, CI                                                   | Hecho                                                                                |
| 17    | Documentar instalación                                | [LOCAL_DEVELOPMENT](../setup/LOCAL_DEVELOPMENT.md)                               | Hecho                                                                                |

Detalle de cada tarea y su verificación en el [informe de la Fase 1](../reports/PHASE_1_REPORT.md).

## 8. Requisitos previos de Windows 11

Windows 11 22H2 o superior, 16 GB de RAM recomendados y 20 GB libres; Git 2.40+; Node.js 24
LTS con Corepack; pnpm 10 (lo instala Corepack); Python 3.13; Docker Desktop con WSL2;
VS Code. Instalación paso a paso en [LOCAL_DEVELOPMENT](../setup/LOCAL_DEVELOPMENT.md).

## 9. Estructura definitiva del monorepositorio

Se mantiene la estructura de la sección 5, ampliada donde era necesario (`apps/backend/apps/core`,
`docs/setup`, `docs/reports`, `tests/e2e`). Git no guarda carpetas vacías: las carpetas
previstas se crean cuando reciben su primer archivo. Árbol comentado en
[ARCHITECTURE](../ARCHITECTURE.md#estructura-del-monorepositorio).

## 10. Primeros comandos

Ver [LOCAL_DEVELOPMENT](../setup/LOCAL_DEVELOPMENT.md) y el [README](../../README.md).
