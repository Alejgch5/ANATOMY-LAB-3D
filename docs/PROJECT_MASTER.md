# ANATOMY LAB 3D: documento maestro del proyecto

> Resumen operativo del documento maestro de desarrollo (v1.0, diciembre de 2026) y estado
> actual del proyecto. Es el punto de entrada a la documentación; el detalle vive en los
> documentos enlazados. Última actualización: Fase 9, modelo de negocio (22 de diciembre de 2026).

## Visión

Plataforma universitaria integral para estudiar anatomía humana con representaciones
tridimensionales realistas, interactivas y académicamente fundamentadas. No es solo un
atlas 3D: integra disección virtual, relaciones anatómicas, biblioteca académica,
neuroanatomía, anatomía radiológica y clínica, evaluaciones (incluido Spotter), cursos,
seguimiento del aprendizaje, tutor educativo, aplicación móvil y contenido sin conexión.

- **Concepto:** «Explora. Comprende. Relaciona. Aprende.»
- **Objetivo principal:** que el estudiante comprenda la anatomía explorando las
  estructuras, sus relaciones espaciales, sus funciones y sus implicaciones clínicas.
- **Público:** estudiantes de Medicina (primer enfoque), Enfermería, Fisioterapia,
  Odontología y otras ciencias de la salud; docentes e instituciones.
- **Plataformas:** web, Android e iOS. **Idiomas:** español (principal) e inglés; el latín
  anatómico es terminología de cada estructura, no un idioma de interfaz.

## Principios fundamentales

1. La precisión anatómica está por encima de la cantidad de contenido.
2. La experiencia 3D debe aportar valor educativo real.
3. Toda estructura tiene identidad única.
4. Toda relación tiene un significado explícito.
5. Los modelos pueden sustituirse sin romper el contenido.
6. El sistema funciona en equipos de diferentes capacidades.
7. El estudiante puede aprender sin pagar.
8. El contenido está documentado.
9. Las licencias se respetan.
10. La arquitectura permite crecer.
11. El código es mantenible.
12. La aplicación es accesible.
13. Las funcionalidades están probadas.
14. La información médica tiene fuentes.
15. La IA apoya el aprendizaje; no sustituye la validación científica.

## Arquitectura en una frase

Monolito modular Django + DRF (PostgreSQL, Redis, Celery) con API REST versionada
`/api/v1/` y contrato OpenAPI; aplicación web React + Vite (Three.js, React Three Fiber y
Drei para el visor); aplicación móvil React Native + Expo; monorepositorio pnpm; Docker
Compose en desarrollo; GitHub Actions; Cloudflare y almacenamiento S3 compatible en
producción. Detalle en [ARCHITECTURE](ARCHITECTURE.md).

## Estado actual

| Fase | Nombre           | Estado                                                                                                                                                                                                                                                                    |
| ---- | ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | Fundamentos      | **Completada** (pendiente de verificación en Windows 11 por el equipo)                                                                                                                                                                                                    |
| 2    | Modelo anatómico | **Completada** ([informe](reports/PHASE_2_REPORT.md))                                                                                                                                                                                                                     |
| 3    | Motor 3D         | **Completada** ([informe](reports/PHASE_3_REPORT.md))                                                                                                                                                                                                                     |
| 4    | Integración      | **Completada** ([informe](reports/PHASE_4_REPORT.md)): primera demostración funcional con datos ficticios                                                                                                                                                                 |
| 5    | Aprendizaje      | **Completada** ([informe](reports/PHASE_5_REPORT.md)): plataforma académica funcional con contenido didáctico ficticio                                                                                                                                                    |
| 6    | Evaluaciones     | **Completada** ([informe](reports/PHASE_6_REPORT.md)): anatomía real y laboratorio de evaluación; casos clínicos ficticios                                                                                                                                                |
| 7    | Aplicación móvil | **Completada** ([informe](reports/PHASE_7_REPORT.md)): app Android e iOS con visor 3D, aprendizaje, evaluaciones, progreso, descargas y sincronización, probada en las dos plataformas                                                                                    |
| 8    | Universidades    | **Completada** ([informe](reports/PHASE_8_REPORT.md)): instituciones, docentes, grupos, cursos, evaluaciones institucionales, calificaciones y administración institucional, con autorización en el backend                                                               |
| 9    | Monetización     | **Completada** ([informe](reports/PHASE_9_REPORT.md)): planes Free, Plus e Institution sin precios, permisos premium en el backend, suscripciones y pagos por adaptador (proveedor simulado en desarrollo) y licencias institucionales                                    |
| 10   | Producción       | **Completada en lo técnico** ([informe](reports/PHASE_10_REPORT.md)): imágenes de producción, CSP, copias cifradas con restauración probada, monitorización y rendimiento, probados en la CI. **Sin desplegar**: proveedores, dominio y secretos dependen del responsable |

Lo que existe hoy:

- Infraestructura local (Docker Compose con PostgreSQL 17, Redis 7, API, worker, beat y
  web), autenticación completa, roles, estado del sistema e interfaz bilingüe con modo
  oscuro y claro.
- **Base de conocimiento anatómico preparada para todos los sistemas**: estructuras con
  nombres en tres idiomas, jerarquía, relaciones tipadas con su inverso, detalles por tipo,
  accidentes, variantes, citas verificables e identificadores externos.
- **Flujo editorial** con cuatro ojos, versiones inmutables y publicación que no expone
  borradores. La herramienta editorial es la administración de Django por roles
  ([guía](anatomy/EDITORIAL_GUIDE.md)).
- **API pública** de lectura del contenido publicado, reportes de errores, registro de
  procedencia en base de datos, activos 3D con mapeo de nodos y manifiestos para el visor.
- **Visor 3D** público (`/viewer`) con las 20 funciones de la sección 8.2: rotación, zoom,
  selección, ocultar, aislar, transparencia, 13 capas, disección, planos, etiquetas,
  relaciones, búsqueda, comparación y exploración por sistemas y regiones. El núcleo
  (`packages/viewer-core`) no depende de React. Carga progresiva con LOD y Draco, perfiles
  gráficos, calidad adaptativa y métricas exportables ([3D_ENGINE](3D_ENGINE.md)).
- **Atlas** público (`/atlas`) conectado a la base de datos: exploración por sistemas y por
  regiones, buscador global, ficha anatómica completa con los atributos de cada tipo, relaciones,
  bibliografía y reporte de errores, y enlace con el visor, que muestra la ficha de la selección,
  sus relaciones y el recorrido de nervios y vasos. Cumple la **primera demostración funcional**
  de la sección 25 con datos ficticios (prueba E2E de los 13 pasos).
- **Aprendizaje** (Fase 5): lecciones, recorridos guiados y disecciones guiadas con revisión
  humana, legibles sin 3D y con su guía paso a paso en el visor (`/learning`); **biblioteca**
  con glosario, imágenes con licencia y bibliografía citada (`/library`); **progreso** del
  estudiante con estructuras vistas y estudiadas y recomendaciones explicables
  (`/app/progress`); verificación del correo y restablecimiento de la contraseña.
- **Anatomía humana real** (Fase 6): unas 2400 estructuras publicadas con su revisión académica
  pendiente y visible, de BodyParts3D 4.0 (esqueleto y cuerpo completo), Z-Anatomy (lo que
  BodyParts3D no tiene) y el Human Reference Atlas (cuerpo femenino), con las relaciones de
  FMA 5.1.0 (inervación, irrigación, drenaje, ramas, articulaciones, origen e inserción) y cuatro
  modelos 3D reales con procedencia y licencia (ADR 0033-0039). Revisión académica progresiva
  con rol propio (ADR 0032).
- **Laboratorio de evaluación** (Fase 6, `/evaluations`; ADR 0040): preguntas generadas desde
  la anatomía publicada (sistema, región, relaciones, identificación 3D y spotter), evaluaciones
  configuradas y práctica libre, examen con tiempo, corrección en el servidor con explicación y
  fuentes, estadísticas, estructuras dominadas y casos clínicos editoriales.
- **Aplicación móvil** (Fase 7, `apps/mobile`): Android e iOS con el mismo núcleo del visor,
  aprendizaje, evaluaciones, progreso, descargas sin conexión y sincronización.
- **Plataforma universitaria** (Fase 8, `/app/courses`; ADR 0045-0047): instituciones con roles
  e invitaciones, cursos con código, grupos y módulos, evaluaciones del curso con ventana,
  intentos y resultados al cierre, calificaciones con CSV, estadísticas del curso, panel docente
  y administración institucional con cifras agregadas. La autorización la decide el backend.
- **Modelo de negocio** (Fase 9, `/plans`; ADR 0048-0050): Free, Plus e Institution sin
  precios; permisos premium decididos en el backend (actividades Plus como muestra, estadísticas
  avanzadas); suscripciones con un proveedor de pagos por adaptador, webhooks firmados e
  idempotentes y sin datos de tarjetas (en desarrollo, un proveedor simulado; el cobro real está
  desactivado); licencias institucionales con plazas e informe agregado. La app muestra el plan
  sin vender nada.
- **Producción** (Fase 10; ADR 0051-0054): imágenes del backend (Gunicorn, WhiteNoise) y de la
  web (Nginx con una CSP estricta), compose para un servidor, registros JSON con identificador de
  petición, salud de vida, de dependencias y de las tareas periódicas, seguimiento de errores
  opcional, copias cifradas con age y restauración probada en cada envío, búsqueda de secretos y
  auditoría de dependencias en la CI, y presupuestos de consultas y de tamaño de la web.
- Contrato OpenAPI 1.10.0 con cliente tipado, auditoría, pruebas (unitarias, integración, E2E
  con WebGL en Chromium, Firefox y WebKit, concurrencia y accesibilidad automática con axe),
  integración continua y documentación.

**El contenido didáctico real todavía no existe:** las lecciones, recorridos, disecciones,
evaluaciones de ejemplo, casos clínicos y la institución de ejemplo son **ficticios** de
desarrollo (producción no permite publicarlos). La anatomía real está publicada con la revisión académica **pendiente** hasta que
haya un revisor designado, y los textos didácticos reales necesitan autores y esa revisión.

## Módulos funcionales

| #   | Módulo                          | Fase prevista                                                                                                                       |
| --- | ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| 01  | Atlas anatómico                 | 2-4                                                                                                                                 |
| 02  | Disección virtual               | 3 (visor) y 5 (disección guiada, hecha)                                                                                             |
| 03  | Relaciones anatómicas           | 2-4                                                                                                                                 |
| 04  | Biblioteca anatómica            | 5 (hecho: glosario, imágenes y bibliografía)                                                                                        |
| 05  | Neuroanatomía                   | **Aprobada desde la Fase 3** (aclaración del 13-12-2026); progresiva tras esqueleto y músculos                                      |
| 06  | Anatomía radiológica            | Sin fase; **propuesta**: 6                                                                                                          |
| 07  | Anatomía clínica                | 6                                                                                                                                   |
| 08  | Evaluaciones (incluido Spotter) | 6                                                                                                                                   |
| 09  | Aula virtual                    | 8 (hecho: cursos, docentes, estudiantes, grupos, lecciones y actividades, evaluaciones y calificaciones; las lecciones, desde la 5) |
| 10  | Seguimiento                     | 5 (básico, hecho) y 6 (estadísticas y dominio)                                                                                      |
| 11  | Tutor anatómico                 | Sin fase; **propuesta**: tras la 6, con proveedor de IA por decidir                                                                 |
| 12  | Contenido offline               | 7 (móvil, hecho: paquetes por modelo, versiones, espacio, borrado y sincronización); web, **propuesta**: más adelante               |

Las propuestas están razonadas en [ROADMAP](ROADMAP.md) y requieren aprobación.

## Usuarios y negocio

- **Roles:** VISITOR (anónimo), STUDENT, TEACHER, ANATOMY_EDITOR, INSTITUTION_ADMIN y
  SYSTEM_ADMIN. La autorización se aplica siempre en el backend ([SECURITY](SECURITY.md)).
- **Freemium:** FREE (contenido anatómico fundamental siempre gratuito), PLUS e
  INSTITUTION. Sin precios hasta analizar costes y mercado; los pagos, mediante un
  proveedor externo, nunca con datos de tarjetas en la plataforma. Implementado en la Fase 9
  (ADR 0048-0050) con el cobro desactivado hasta elegir el proveedor.

## Calidad del contenido

Flujo editorial DRAFT → UNDER_REVIEW → VERIFIED → PUBLISHED (→ DEPRECATED). Cada estructura
publicada necesita referencias verificables y revisión humana especializada; la IA no
certifica contenido médico. Los datos de prueba se identifican siempre como ficticios.
Ver [ANATOMY_DATA_MODEL](ANATOMY_DATA_MODEL.md) y [LICENSING](LICENSING.md).

## Decisiones pendientes del responsable del proyecto

| Decisión                                                                                                                                                                                                                                                                                                                    | Necesaria antes de                                                                                          |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Identificar a la persona revisora académica (el rol existe desde la Fase 6, ADR 0032) y registrar su perfil para revisar el [registro de revisión](anatomy/ACADEMIC_REVIEW.md) y el esqueleto                                                                                                                               | Validar el contenido real (hoy publicado como pendiente)                                                    |
| Z-Anatomy, autorizado para uso académico el 15-12-2026 ([ADR 0038](decisions/0038-z-anatomy-para-la-anatomia-que-falta.md)): publicar los modelos derivados con CC BY-SA 4.0 y, según el licenciante, el código de la aplicación; revisión legal de esa interpretación                                                      | Distribuir la aplicación con modelos de Z-Anatomy; cualquier uso comercial                                  |
| Equipos concretos de cada perfil de referencia y de Android de gama media ([ADR 0027](decisions/0027-perfiles-de-referencia-y-objetivos-de-rendimiento.md))                                                                                                                                                                 | Medir y calibrar los perfiles gráficos                                                                      |
| Cuenta de Resend, dominio verificado (SPF, DKIM, DMARC) y `RESEND_API_KEY` como secreto (proveedor decidido el 13-12-2026, [ADR 0034](decisions/0034-correo-con-resend-y-verificacion-obligatoria.md))                                                                                                                      | Abrir el registro a usuarios reales                                                                         |
| **Fuente verificable de las relaciones anatómicas** (articulaciones; origen, inserción e inervación de los músculos). Recomendación: FMA, tras verificar su licencia y permitir su descarga ([ADR 0033](decisions/0033-esqueleto-real-de-bodyparts3d.md))                                                                   | Publicar articulaciones y músculos con relaciones                                                           |
| Licencia de la terminología en español                                                                                                                                                                                                                                                                                      | Cargar terminología (Fase 2)                                                                                |
| Jurisdicción de privacidad y política de datos de estudiantes                                                                                                                                                                                                                                                               | Antes de datos reales de estudiantes: la Fase 8 minimiza los datos (ADR 0047), pero la política legal falta |
| Proveedor de IA del tutor                                                                                                                                                                                                                                                                                                   | Módulo 11                                                                                                   |
| Proveedor de pagos (adaptador, firma de sus webhooks y secreto del despliegue), precios tras analizar costes y validar el mercado, impuestos y facturación, condiciones y reembolsos, y política de compras en las tiendas de aplicaciones                                                                                  | Antes de cobrar: la Fase 9 deja el cobro desactivado y solo el proveedor simulado de desarrollo (ADR 0049)  |
| Revisión legal del plan Plus frente a las licencias SA (Z-Anatomy, CC BY-SA 4.0) y qué contenido real será Plus                                                                                                                                                                                                             | Antes de cobrar ([LICENSING](LICENSING.md#compartir-igual-sa-y-modelo-de-negocio))                          |
| Licencia del repositorio (hoy `UNLICENSED`, todos los derechos reservados)                                                                                                                                                                                                                                                  | Publicar código o aceptar contribuciones externas                                                           |
| Proveedores de alojamiento, base de datos, Redis, almacenamiento, CDN y dominio, con la [matriz de requisitos](DEPLOYMENT.md#elegir-los-proveedores); cuentas y secretos; copias en otra cuenta con la clave de age guardada fuera del servidor; monitor de disponibilidad y, si se quiere, seguimiento de errores (Sentry) | Fase 10                                                                                                     |
| Cuentas de desarrollador de Apple y Google, firma de la app e identificador definitivo (hoy `com.anatomylab3d.app`, provisional)                                                                                                                                                                                            | Publicar la app en las tiendas                                                                              |
| Migración de Node 24 a Node 26 (sin Corepack)                                                                                                                                                                                                                                                                               | Antes de abril de 2028 ([ADR 0001](decisions/0001-monorepo-pnpm-node-24.md))                                |

## Decisiones del responsable del proyecto

| Fecha      | Decisión                                                                                                                                                                                                                             | Dónde se documenta                                                                                        |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------- |
| 2026-12-09 | Verificación del correo y restablecimiento de la contraseña en la Fase 5                                                                                                                                                             | [ROADMAP](ROADMAP.md), [ADR 0028](decisions/0028-correos-de-la-cuenta-verificacion-y-restablecimiento.md) |
| 2026-12-09 | Revisión académica por un médico anatomista o docente de Anatomía Humana; nada generado por IA se considera validado sin revisión                                                                                                    | [ADR 0025](decisions/0025-proceso-de-revision-academica.md)                                               |
| 2026-12-09 | Z-Anatomy y BodyParts3D como fuentes iniciales, Blender para prepararlas, ficha completa por activo y ningún activo con licencia desconocida                                                                                         | [ADR 0026](decisions/0026-fuentes-de-activos-3d-y-preparacion-con-blender.md)                             |
| 2026-12-09 | Perfiles de referencia (mínimo, recomendado y alto) y Android de gama media; objetivos iniciales de 30 y 60 FPS, sujetos a mediciones                                                                                                | [ADR 0027](decisions/0027-perfiles-de-referencia-y-objetivos-de-rendimiento.md)                           |
| 2026-12-09 | Pull request hacia `main` para ejecutar GitHub Actions, sin fusión automática: revisar, corregir y documentar antes de pedir la aprobación                                                                                           | [CONTRIBUTING](CONTRIBUTING.md#integración-y-fusión), [TESTING](TESTING.md#integración-continua)          |
| 2026-12-09 | Fusionar la pull request de las Fases 1 a 4 en `main` (CI en verde) y desarrollar la Fase 5 en la misma rama, con otra pull request solo para la CI                                                                                  | [TESTING](TESTING.md#pull-request-de-las-fases-1-a-4)                                                     |
| 2026-12-16 | Anatomía femenina con el Human Reference Atlas: su cuerpo femenino de referencia (CC BY 4.0) como modelo propio, sin la placenta ni el nódulo linfático de ratón                                                                     | [ADR 0039](decisions/0039-human-reference-atlas-para-la-anatomia-femenina.md)                             |
| 2026-12-20 | Laboratorio de evaluación: preguntas generadas desde la anatomía publicada (sistema, región, relaciones de FMA, identificación 3D y spotter), intentos corregidos en el servidor, estadísticas, dominio y casos clínicos editoriales | [ADR 0040](decisions/0040-laboratorio-de-evaluacion.md)                                                   |
| 2026-12-21 | Iniciar la Fase 7 (aplicación móvil)                                                                                                                                                                                                 | [informe de la Fase 7](reports/PHASE_7_REPORT.md)                                                         |
| 2026-12-22 | Iniciar la Fase 8 (universidades)                                                                                                                                                                                                    | [informe de la Fase 8](reports/PHASE_8_REPORT.md)                                                         |
| 2026-12-22 | Iniciar la Fase 9 (monetización)                                                                                                                                                                                                     | [informe de la Fase 9](reports/PHASE_9_REPORT.md)                                                         |

Regla general: toda decisión técnica, anatómica, legal o de rendimiento queda documentada y es
verificable, y la información desconocida no se sustituye por supuestos.

## Mapa de la documentación

| Documento                                                               | Contenido                                                   |
| ----------------------------------------------------------------------- | ----------------------------------------------------------- |
| [ARCHITECTURE](ARCHITECTURE.md)                                         | Componentes, flujos, estructura del monorepositorio         |
| [DATABASE](DATABASE.md)                                                 | Esquema actual, convenciones y tablas previstas             |
| [ANATOMY_DATA_MODEL](ANATOMY_DATA_MODEL.md)                             | Modelo de conocimiento anatómico (borrador para la Fase 2)  |
| [3D_ENGINE](3D_ENGINE.md)                                               | Motor 3D implementado: arquitectura, funciones, rendimiento |
| [performance/MEASUREMENT_PROTOCOL](performance/MEASUREMENT_PROTOCOL.md) | Protocolo de medición del rendimiento del visor             |
| [API_SPECIFICATION](API_SPECIFICATION.md)                               | Convenciones, endpoints y contrato OpenAPI                  |
| [DESIGN_SYSTEM](DESIGN_SYSTEM.md)                                       | Tokens, componentes, accesibilidad                          |
| [LICENSING](LICENSING.md)                                               | Licencias, fuentes y registro de procedencia                |
| [SECURITY](SECURITY.md)                                                 | Controles implementados y pendientes                        |
| [ROADMAP](ROADMAP.md)                                                   | Fases, criterios y asignación propuesta de módulos          |
| [CONTRIBUTING](CONTRIBUTING.md)                                         | Flujo de trabajo, estilo, dependencias, traducciones        |
| [DEPLOYMENT](DEPLOYMENT.md)                                             | Despliegue: artefactos, proveedores y pasos                 |
| [OPERATIONS](OPERATIONS.md)                                             | Manual de operación (salud, registros, incidentes, copias)  |
| [TESTING](TESTING.md)                                                   | Estrategia y ejecución de pruebas                           |
| [CHANGELOG](CHANGELOG.md)                                               | Historial de cambios                                        |
| [decisions/](decisions/README.md)                                       | Registro de decisiones de arquitectura (ADR)                |
| [setup/LOCAL_DEVELOPMENT](setup/LOCAL_DEVELOPMENT.md)                   | Instalación en Windows 11                                   |
| [architecture/PHASE_0_ANALYSIS](architecture/PHASE_0_ANALYSIS.md)       | Análisis inicial del documento maestro                      |
| [reports/PHASE_1_REPORT](reports/PHASE_1_REPORT.md)                     | Informe de cierre de la Fase 1                              |
| [reports/PHASE_2_REPORT](reports/PHASE_2_REPORT.md)                     | Informe de cierre de la Fase 2                              |
| [reports/PHASE_3_REPORT](reports/PHASE_3_REPORT.md)                     | Informe de cierre de la Fase 3                              |
| [anatomy/EDITORIAL_GUIDE](anatomy/EDITORIAL_GUIDE.md)                   | Guía para editores y revisores                              |
