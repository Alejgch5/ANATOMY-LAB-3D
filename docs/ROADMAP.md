# Hoja de ruta

> Las 10 fases del documento maestro (sección 22). Cada fase empieza solo con la
> autorización del responsable del proyecto y sin errores críticos pendientes en la
> anterior. Las asignaciones marcadas como **propuesta** requieren aprobación.

## Resumen

| Fase | Nombre           | Entregable                                                       | Estado                                                                                                                     |
| ---- | ---------------- | ---------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| 1    | Fundamentos      | Infraestructura local funcional                                  | **Completada** ([informe](reports/PHASE_1_REPORT.md))                                                                      |
| 2    | Modelo anatómico | Base de conocimiento preparada para todos los sistemas           | **Completada** ([informe](reports/PHASE_2_REPORT.md))                                                                      |
| 3    | Motor 3D         | Visor 3D funcional                                               | **Completada** ([informe](reports/PHASE_3_REPORT.md))                                                                      |
| 4    | Integración      | Atlas 3D conectado a la base de datos (**primera demostración**) | **Completada** ([informe](reports/PHASE_4_REPORT.md))                                                                      |
| 5    | Aprendizaje      | Plataforma académica funcional                                   | **Completada** ([informe](reports/PHASE_5_REPORT.md))                                                                      |
| 6    | Evaluaciones     | Laboratorio de evaluación                                        | **Completada** ([informe](reports/PHASE_6_REPORT.md))                                                                      |
| 7    | Aplicación móvil | Aplicación móvil funcional                                       | **Completada** ([informe](reports/PHASE_7_REPORT.md))                                                                      |
| 8    | Universidades    | Plataforma universitaria                                         | **Completada** ([informe](reports/PHASE_8_REPORT.md))                                                                      |
| 9    | Monetización     | Modelo de negocio implementado                                   | **Completada** ([informe](reports/PHASE_9_REPORT.md))                                                                      |
| 10   | Producción       | Producto preparado para el lanzamiento                           | **Completada** en lo técnico; el lanzamiento depende de decisiones del responsable ([informe](reports/PHASE_10_REPORT.md)) |

## Fases

### Fase 1. Fundamentos (completada)

Repositorio, monorepositorio, Docker, React, Django, PostgreSQL, Redis, variables de
entorno, autenticación, estructura de carpetas y documentación.

### Fase 2. Modelo anatómico

Sistemas, regiones, estructuras, relaciones, terminología, fichas, referencias, modelos 3D
e identificadores. **Completada**: modelo en [ANATOMY_DATA_MODEL](ANATOMY_DATA_MODEL.md),
herramienta editorial en la [guía editorial](anatomy/EDITORIAL_GUIDE.md) y detalle en el
[informe](reports/PHASE_2_REPORT.md).

Criterios de aceptación cumplidos:

- migraciones y API de lectura con pruebas;
- flujo editorial con permisos por rol y cuatro ojos;
- auditoría;
- datos de prueba marcados como ficticios;
- ninguna estructura publicable sin referencias verificables y revisión de otra persona.

Siguen abiertos estos requisitos de contenido (no de software), necesarios antes de
publicar contenido real:

- revisor anatómico identificado;
- licencia de la terminología en español;
- primeras fuentes del registro de procedencia aprobadas.

### Fase 3. Motor 3D

Escena, cámara, iluminación, ModelLoader, selección, raycasting, capas, transparencia,
resaltado y controles. **Completada**: visor público en `/viewer` con las 20 funciones de la
sección 8.2, núcleo `packages/viewer-core` y modelo geométrico ficticio de prueba
([3D_ENGINE](3D_ENGINE.md) e [informe](reports/PHASE_3_REPORT.md)).

Criterios de aceptación:

- componentes del visor con pruebas unitarias: **cumplido** (93 pruebas en Node, 99 % de
  sentencias) y E2E con WebGL real;
- carga por activo (cada activo es una región) y bajo demanda, con LOD y compresión:
  **cumplido**;
- perfiles LOW, MEDIUM y HIGH: **implementados**. Las **mediciones en dispositivos reales**
  siguen pendientes: hay instrumentación y [protocolo](performance/MEASUREMENT_PROTOCOL.md),
  pero faltan los dispositivos de referencia. Sin ellas, los perfiles y la calidad adaptativa
  quedan como provisionales.

Siguen abiertos, como en la Fase 2: el revisor anatómico (que validará, entre otras cosas, el
orden de disección) y los modelos con licencia que sustituirán al ficticio.

### Fase 4. Integración

API, selección anatómica, fichas, relaciones, buscador y navegación.
**Primera demostración funcional** (sección 25), que exige las Fases 2-4:

1. Abrir ANATOMY LAB 3D.
2. Visualizar una región anatómica.
3. Rotar el modelo.
4. Acercar y alejar.
5. Seleccionar un músculo.
6. Resaltar el músculo.
7. Consultar su ficha.
8. Ocultarlo.
9. Seleccionar un nervio.
10. Consultar su trayecto.
11. Consultar los músculos que inerva.
12. Mostrar estructuras relacionadas.
13. Activar y desactivar capas.

No se considerará terminada si solo muestra un modelo 3D sin interacción anatómica real, ni
si usa datos anatómicos no revisados presentados como válidos.

**Completada** como demostración del software ([informe](reports/PHASE_4_REPORT.md)): atlas
en `/atlas` (exploradores por sistemas y regiones, buscador global, ficha completa por tipo con
relaciones y bibliografía), visor integrado (ficha compacta, recorridos, enlace profundo,
árbol anatómico, barra rápida) y la prueba E2E `first-demo.spec.ts`, que recorre los 13 pasos
con WebGL real. Los datos son la red **ficticia** de desarrollo, marcada como tal en todas las
pantallas: no se presentan como anatomía validada.

Criterios de aceptación:

- interacción anatómica real (selección en 3D, ficha, relaciones, trayecto, capas) conectada a
  la base de datos: **cumplido** y probado de principio a fin;
- ningún dato no revisado presentado como válido: **cumplido** (todo es ficticio y está
  marcado);
- la correspondencia entre relaciones y secciones de la ficha es una **propuesta** pendiente
  del revisor anatómico ([ADR 0022](decisions/0022-ficha-por-tipo-a-partir-de-relaciones-tipadas.md)).

Para la demostración con contenido real siguen faltando, como en las fases anteriores, el
revisor anatómico, la licencia de la terminología, fuentes aprobadas y modelos con licencia.

### Fase 5. Aprendizaje

Biblioteca, lecciones, disección, recorridos y progreso. Incluye además el restablecimiento de la
contraseña y la verificación del correo, **reprogramados** desde la Fase 2 con la aprobación del
responsable del 9-12-2026 ([SECURITY](SECURITY.md#pendientes)).

Decisiones del responsable que condicionan esta fase y las siguientes (9-12-2026):

- revisión académica de todo el contenido real ([ADR 0025](decisions/0025-proceso-de-revision-academica.md));
- Z-Anatomy y BodyParts3D como fuentes 3D iniciales, preparadas con Blender
  ([ADR 0026](decisions/0026-fuentes-de-activos-3d-y-preparacion-con-blender.md));
- perfiles de referencia y objetivos de rendimiento
  ([ADR 0027](decisions/0027-perfiles-de-referencia-y-objetivos-de-rendimiento.md)).

**Completada** como plataforma del software ([informe](reports/PHASE_5_REPORT.md)):

- **Lecciones, recorridos guiados y disecciones guiadas** con el flujo editorial y la revisión
  humana de todo el contenido ([ADR 0029](decisions/0029-contenido-de-aprendizaje-y-su-publicacion.md)).
  Cada actividad se lee entera sin 3D y tiene su guía paso a paso en el visor
  ([ADR 0030](decisions/0030-escenas-de-los-pasos-y-guia-en-el-visor.md)).
- **Biblioteca:** glosario, imágenes con licencia y bibliografía citada.
- **Progreso:** actividades, estructuras vistas y estudiadas y recomendaciones explicables
  ([ADR 0031](decisions/0031-progreso-del-estudiante-y-privacidad.md)).
- **Cuenta:** verificación del correo y restablecimiento de la contraseña
  ([ADR 0028](decisions/0028-correos-de-la-cuenta-verificacion-y-restablecimiento.md)).
- **Auditoría automática de accesibilidad** (axe, WCAG 2.1 A y AA) en las E2E.

Todo el contenido didáctico es **ficticio** y está marcado como tal. Criterios de aceptación:

- plataforma académica funcional de principio a fin: **cumplido** y probado con E2E (del
  catálogo a la guía en el visor y al progreso);
- ningún contenido generado por IA presentado como validado: **cumplido** (las actividades
  son ficticias; la estructura didáctica y los niveles de progreso son propuestas en el
  [registro de revisión](anatomy/ACADEMIC_REVIEW.md));
- los **cursos** (`GET /learning/courses/`), que el documento maestro situaba aquí, pasan a la
  Fase 8: son institucionales y agrupan actividades que ya existen.

Para la plataforma con contenido real faltan el revisor académico, el proveedor de correo,
modelos 3D e imágenes con licencia aprobada y actividades revisadas.

### Fase 6. Evaluaciones y primera anatomía real (completada)

Spotter, cuestionarios, casos clínicos, resultados y estadísticas
([informe de la fase](reports/PHASE_6_REPORT.md)). El responsable autorizó la fase el
13-12-2026 con una prioridad previa: **anatomía humana 3D real**, por este orden:

1. **Sistema esquelético — hecho** (ADR 0033 y 0036): esqueleto de BodyParts3D 4.0 con 147
   estructuras publicadas, huesos seleccionables, fichas, regiones, procedencia y licencia, E2E
   y mediciones, y sus **172 articulaciones** de FMA 5.1.0.
2. **Músculos — hecho con lo que hay en las fuentes** (ADR 0037 y 0038): las 208 piezas
   musculares de BodyParts3D 4.0 y los músculos que le faltaban, de Z-Anatomy (dorsal ancho,
   recto del abdomen, masetero, temporal...), con origen, inserción, uniones, inervación e
   irrigación de FMA cuando FMA las declara. FMA no describe acciones: quedan pendientes de una
   fuente verificable.
3. **Neuroanatomía — hecho con lo que hay en las fuentes:** 63 estructuras del sistema nervioso
   central y los nervios de la órbita de BodyParts3D; los nervios periféricos, sus ramos y sus
   plexos, con modelo 3D, de Z-Anatomy (ADR 0038); las regiones del encéfalo (atlas de Allen) y
   los segmentos de la médula espinal del cuerpo femenino del HRA (ADR 0039); y 59 nervios de FMA
   que siguen sin modelo 3D.
4. **Resto de sistemas — hecho:** vasos, corazón, aparatos respiratorio, digestivo, urinario y
   genital masculino, glándulas, ligamentos, nódulos linfáticos, órganos de los sentidos y piel,
   en el cuerpo de BodyParts3D 4.0 y en el de Z-Anatomy.
5. **Anatomía femenina — hecho** (ADR 0039, decisión del 16-12-2026): el cuerpo femenino del Human
   Reference Atlas (CC BY 4.0) como modelo propio, con útero y sus partes, ovarios, tubas
   uterinas, vagina, ligamentos del útero y del ovario, mama y vasos uterinos, y el resto del
   cuerpo de la mujer del Visible Human (523 estructuras, 315 nuevas).

6. **Laboratorio de evaluación — hecho** (ADR 0040, el entregable de la fase): preguntas que se
   generan desde la anatomía publicada (sistema y región de una estructura, relaciones de FMA,
   identificación con un clic en el modelo 3D y **spotter** con la estructura resaltada y el
   nombre escrito), evaluaciones que configura el equipo editorial y práctica libre con alcance,
   modelo, modo práctica o examen, tiempo límite y tiempo por estación aplicados por el
   servidor; retroalimentación con la explicación, las fichas y las fuentes; resultados,
   estadísticas por tipo, sistema y región, errores frecuentes, historial y estructuras
   **dominadas** (tres respuestas correctas seguidas). **Casos clínicos** como actividad editorial
   con revisión académica, por ahora solo FICTICIOS de desarrollo.

Hecho además en esta fase: revisión académica progresiva (ADR 0032), correo con Resend y
verificación obligatoria al abrir el registro (ADR 0034) y E2E en tres navegadores (ADR 0035).
Los cursos siguen en la Fase 8; los exámenes institucionales vigilados, también (necesitan
modelos sin nombres y otras medidas: ADR 0040).

### Fase 7. Aplicación móvil (completada)

React Native, navegación, visor, descargas y sincronización
([apps/mobile](../apps/mobile/README.md)).

1. **Spike del visor 3D — hecho** ([ADR 0041](decisions/0041-visor-movil-en-webview-con-viewer-core.md),
   [mediciones](performance/MOBILE_SPIKE.md)). El núcleo de la web (`viewer-core`) en una
   WebView con un protocolo tipado (`packages/viewer-bridge`). React Three Fiber para navegador
   no funciona en React Native, y nada justifica Unity.
2. **Backend para clientes nativos — hecho**, contrato 1.7.0:
   - sesión con el refresh token en el cuerpo ([ADR 0042](decisions/0042-sesion-en-la-app-nativa.md));
   - paquetes sin conexión por modelo 3D, con versión de contenido por SHA-256;
   - sincronización idempotente del progreso ([ADR 0043](decisions/0043-contenido-sin-conexion-y-sincronizacion.md)).
3. **App Expo — hecha**:
   - Navegación táctil por pestañas.
   - Atlas con búsqueda, sistemas y regiones, y fichas por tipo (el dominio compartido con la
     web está en `packages/anatomy-domain`).
   - Visor 3D táctil con selección, aislamiento, capas, vistas y ficha.
   - Actividades guiadas con la escena de cada paso.
   - Evaluaciones, práctica libre y casos clínicos.
   - Progreso, cuenta con sesión en el llavero y ajustes.
4. **Contenido sin conexión — hecho**:
   - descarga de modelos y fichas con comprobación SHA-256;
   - control de versiones (solo se actualiza lo que cambió) y gestión del espacio;
   - borrado y caché de modelos;
   - cola de progreso sincronizada al recuperar la conexión.
5. **Pruebas en Android e iOS — hechas** ([ADR 0044](decisions/0044-pruebas-de-la-app-en-android-e-ios.md),
   [informe](reports/PHASE_7_REPORT.md)):
   - flujos táctiles de Maestro en el emulador y el simulador de la CI;
   - memoria con el visor abierto;
   - recorrido sin servidor;
   - los 8 flujos pasan en Android y en iOS (en Android, en cuatro ejecuciones seguidas).

Pendiente de decisiones del responsable: los dispositivos de referencia (medidas en
dispositivos reales), las cuentas de desarrollador de Apple y Google, la firma y el
identificador definitivo de la app.

### Fase 8. Universidades (completada)

Entregable del documento maestro: **plataforma universitaria**. Autorizada por el responsable
el 22-12-2026 ([informe](reports/PHASE_8_REPORT.md)).

1. **Instituciones — hecho** ([ADR 0045](decisions/0045-instituciones-membresias-e-invitaciones.md)):
   - las crea la administración del sistema; membresías por rol (estudiante, docente y
     administración institucional);
   - invitaciones por correo que se aceptan con la sesión del correo invitado, ya verificado;
   - dominios de correo opcionales para entrar en los cursos.
2. **Docentes, grupos y cursos — hecho** ([ADR 0046](decisions/0046-cursos-grupos-y-evaluaciones-institucionales.md)):
   - cursos en borrador, activos o archivados, con código para entrar y profesorado;
   - grupos dentro del curso; módulos con actividades publicadas o evaluaciones del curso.
3. **Evaluaciones institucionales — hecho**: el motor del laboratorio con alcance de curso,
   ventana, intentos, grupos y resultados al cerrar el plazo; calificaciones con CSV y
   estadísticas del curso. **No vigiladas**: para exámenes con nota, en el aula.
4. **Panel docente y administración institucional — hecho**, con la autorización en el backend
   (sección 12) y los datos de estudiantes minimizados
   ([ADR 0047](decisions/0047-datos-de-estudiantes-en-las-instituciones.md)).
5. **Pruebas — hechas**: 61 del backend, 31 de la web, la E2E del recorrido completo
   (invitación, curso, estudiante y calificaciones) y la auditoría de accesibilidad.

Fuera de esta fase (ADR 0046): notificaciones (solo el correo de la invitación), foros,
integración LTI, exámenes vigilados y «Mis cursos» en la app móvil. Pendiente del responsable
antes de usar datos reales de estudiantes: la jurisdicción y la política de privacidad.

### Fase 9. Monetización (completada)

Entregable del documento maestro: **modelo de negocio implementado**. Autorizada por el
responsable el 22-12-2026 ([informe](reports/PHASE_9_REPORT.md)).

1. **Free, Plus e Institution — hecho** ([ADR 0048](decisions/0048-planes-y-permisos-premium.md)):
   catálogo de planes y funciones en código; lo «próximamente» (disección y herramientas
   avanzadas, tutor ampliado, descargas ampliadas) no bloquea nada todavía. El contenido
   anatómico fundamental es gratuito en todos los planes.
2. **Permisos premium — hecho**, decididos en el backend con una sola fuente
   (`entitlements.py`): actividades Plus como muestra (`locked`), su progreso y sus casos con
   `403 plus_required`, y estadísticas avanzadas solo con Plus.
3. **Suscripciones y pagos — hecho** ([ADR 0049](decisions/0049-suscripciones-y-pagos.md)):
   proveedor por adaptador, sesiones de pago, eventos firmados (HMAC) e idempotentes,
   cancelación al final del periodo, gracia tras un cobro fallido, caducidad periódica y
   concesiones manuales. **Sin precios ni datos de tarjetas**; el cobro está desactivado por
   defecto y solo existe el proveedor simulado de desarrollo.
4. **Institution — hecho** ([ADR 0050](decisions/0050-licencias-institucionales.md)): licencias
   con fechas, plazas y Plus para los miembros; sin licencia, solo lectura; informe agregado en
   CSV.
5. **Web y app — hecho**: planes sin precios, «Mi plan», pago simulado y avisos Plus en la web;
   en la app, el plan y los avisos Plus, **sin compras dentro de la app**.
6. **Pruebas — hechas**: 50 del backend, 18 de la web, 5 de la app, la E2E del recorrido Free →
   Plus y la auditoría de accesibilidad de las páginas nuevas.

Pendiente del responsable antes de cobrar: el proveedor de pagos, los precios (tras analizar
costes y validar el mercado), impuestos y facturación, condiciones y reembolsos, la revisión
legal de las licencias SA ([LICENSING](LICENSING.md#compartir-igual-sa-y-modelo-de-negocio)) y la
política de compras en las tiendas de aplicaciones.

### Fase 10. Producción (completada en lo técnico)

Entregable del documento maestro: **producto preparado para el lanzamiento**. Autorizada por el
responsable el 22-12-2026 ([informe](reports/PHASE_10_REPORT.md)).

1. **Seguridad — hecho**: CSP estricta sin scripts en línea (probada en los tres navegadores
   contra la imagen de producción), imágenes sin privilegios, búsqueda de secretos en todo el
   historial y auditoría de dependencias en la CI, ruta de la administración nunca en la raíz e
   indicador de sesión sin secreto ([SECURITY](SECURITY.md)).
2. **Pruebas — hecho**: trabajo «Producción» (imágenes, compose, prueba de humo, latido y
   `check --deploy`), E2E sobre la web de producción, restauración de copias en cada envío,
   presupuesto de consultas y de tamaño de la web ([TESTING](TESTING.md)).
3. **Rendimiento — hecho**: sin consultas N+1 en los endpoints principales, líneas base de
   Lighthouse (95 de media, 100 en accesibilidad, buenas prácticas y SEO) y de carga de la API.
4. **Despliegue — preparado, sin desplegar** ([ADR 0051](decisions/0051-produccion-topologia-y-proveedores.md),
   [0052](decisions/0052-imagenes-de-produccion.md)): dos imágenes, compose de un servidor, forma
   para una plataforma de contenedores y matriz para elegir los proveedores. El flujo de
   publicación se escribe cuando haya proveedor.
5. **Monitorización — hecho** ([ADR 0053](decisions/0053-observabilidad.md)): registros JSON con
   identificador de petición, salud por niveles con el latido de las tareas periódicas y
   seguimiento de errores opcional sin datos personales.
6. **Copias de seguridad — hecho** ([ADR 0054](decisions/0054-copias-de-seguridad-y-restauracion.md)):
   cifradas con age, restauración en una base de datos vacía y simulacro documentado.
7. **Documentación final — hecho**: [DEPLOYMENT](DEPLOYMENT.md) y el
   [manual de operación](OPERATIONS.md), además de las actualizaciones de todos los documentos.

Pendiente del responsable antes del lanzamiento: elegir proveedores, dominio y cuentas; crear
los secretos; programar copias y alertas; verificar el dominio en Resend; la revisión académica
del contenido real; la revisión legal de las licencias, la política de privacidad y las
condiciones; y, para la app, las cuentas de las tiendas.

## Neuroanatomía (módulo 05)

**Aprobada desde la Fase 3** (aclaración del responsable del 13-12-2026): no es una
funcionalidad pendiente de autorización. Se desarrolla de forma progresiva después del
esqueleto y de los músculos, que tienen prioridad: encéfalo, médula espinal, nervios
craneales, sistema nervioso periférico, vías, irrigación y relaciones, y correlaciones
clínicas. Usa el modelo anatómico, el visor y el aprendizaje ya existentes.

## Módulos sin fase en el documento maestro (propuesta)

| Módulo                     | Fase propuesta | Motivo                                                                                                                |
| -------------------------- | -------------- | --------------------------------------------------------------------------------------------------------------------- |
| 06 Anatomía radiológica    | 6              | Necesita imágenes con licencia y anonimizadas, y su correspondencia con estructuras 3D; encaja con los casos clínicos |
| 11 Tutor anatómico         | Tras la 6      | Solo puede responder con contenido verificado y citado, que antes no existe; proveedor de IA por decidir              |
| 12 Contenido offline (web) | 7              | Comparte con el móvil la gestión de descargas, versiones y espacio                                                    |
| Notificaciones             | Tras la 9      | Las necesitan sobre todo cursos y grupos; la Fase 8 solo envía el correo de la invitación                             |

## Criterios de aceptación del producto

El producto completo (sección 26) deberá cumplir: arquitectura modular, base anatómica
escalable, modelos identificables, navegación por sistemas y regiones, fichas, relaciones
verificadas, disección, evaluaciones prácticas, casos clínicos, anatomía radiológica,
seguimiento, usuarios y permisos, aplicación móvil, funcionamiento sin conexión parcial,
panel docente, gestión institucional, modelo freemium, seguridad, pruebas, documentación y
control de licencias.

El lanzamiento requerirá contenido anatómico suficiente, revisado y con cobertura
documentada. Crear las categorías de los sistemas no equivale a cobertura anatómica.
