# Informe de la Fase 6: Evaluaciones y anatomía real

> Fecha: 21 de diciembre de 2026. Entregable del documento maestro: **laboratorio de
> evaluación** (Spotter, cuestionarios, casos clínicos, resultados y estadísticas). El
> responsable autorizó la fase el 13-12-2026 con una prioridad previa, la **anatomía humana 3D
> real**, y decidió el 15-12-2026 terminar toda la anatomía de las fuentes verificadas antes de
> las funcionalidades. Este informe resume la fase; el detalle está en los informes de avance
> [1](PHASE_6_ADVANCE_1_REPORT.md), [2](PHASE_6_ADVANCE_2_REPORT.md),
> [3](PHASE_6_ADVANCE_3_REPORT.md), [4](PHASE_6_ADVANCE_4_REPORT.md) y
> [5](PHASE_6_ADVANCE_5_REPORT.md). Estructura según la metodología obligatoria (sección 23).

## Resumen

| Elemento                               | Resultado                                                                                                                                                                                              | Detalle                         |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------- |
| Anatomía real: esqueleto               | **Hecho.** BodyParts3D 4.0 (CC BY 4.0), 147 estructuras y 242 nodos, y sus 172 articulaciones de FMA 5.1.0                                                                                             | ADR 0033 y 0036; avance 1       |
| Anatomía real: todos los sistemas      | **Hecho con lo que tienen las fuentes.** Cuerpo completo de BodyParts3D (897 estructuras nuevas), lo que le faltaba de Z-Anatomy (997) y el cuerpo femenino del Human Reference Atlas (315)            | ADR 0037-0039; avances 2-4      |
| Relaciones                             | **Hecho.** 1366 relaciones de FMA 5.1.0: articulaciones, origen, inserción, uniones, inervación, irrigación, drenaje, ramas y continuidades                                                            | ADR 0036; avances 2-4           |
| Laboratorio de evaluación (entregable) | **Hecho.** Preguntas generadas desde la anatomía publicada, Spotter, identificación 3D, examen con tiempo, retroalimentación con fuentes, resultados, estadísticas y estructuras dominadas             | ADR 0040; avance 5              |
| Casos clínicos                         | **Hecho como funcionalidad**, con flujo editorial y revisión académica; **sin casos reales** (solo uno FICTICIO): no hay autores ni revisores designados                                               | ADR 0040; avance 5              |
| Decisiones del 13-12-2026              | **Hechas.** Revisión académica progresiva con rol propio, correo con Resend y verificación obligatoria al abrir el registro, E2E en Chromium, Firefox y WebKit, neuroanatomía aprobada desde la Fase 3 | ADR 0032, 0034 y 0035; avance 1 |

En la base de datos de desarrollo, con todas las importaciones: **2415 estructuras reales**
publicadas, **1366 relaciones** y **cuatro modelos 3D reales** con su procedencia y licencia.
Todo el contenido real se publica por el flujo de cuatro ojos con la **revisión académica
pendiente** y visible; ningún contenido preparado con ayuda de IA se presenta como validado.

## 1. Objetivo

Entregar el laboratorio de evaluación sobre anatomía real: primero, toda la anatomía humana 3D
disponible en fuentes verificables, sin sustituir lo desconocido por suposiciones; después, las
evaluaciones que la usan.

## 2. Descripción técnica

- **Fuentes verificadas de primera mano**, cada una con su ficha de procedencia, licencia, sumas
  SHA-256 y atribución: BodyParts3D 4.0 (CC BY 4.0), FMA 5.1.0 (CC BY 4.0), Z-Anatomy (CC BY-SA
  4.0, uso académico por decisión del responsable) y el Human Reference Atlas (CC BY 4.0).
- **Cadenas reproducibles** fuente → curación → GLB con tres niveles de detalle → importación
  por el flujo editorial, con reglas de correspondencia documentadas y correcciones explícitas de
  los errores de las fuentes.
- **Revisión académica progresiva** (ADR 0032): rol, historial inmutable por versión y estado
  visible en la API y la web.
- **Laboratorio de evaluación** (ADR 0040): app `assessments`, preguntas generadas y congeladas
  por intento, corrección en el servidor, tiempos aplicados por el servidor, estadísticas y
  dominio; casos clínicos como tipo de actividad editorial.

## 3. Archivos creados

Los de cada avance (ver sus informes): las aplicaciones `review` y `assessments`, los paquetes
de importación de BodyParts3D, FMA, Z-Anatomy y el HRA, las herramientas de generación de
modelos, los datos curados versionados, las pruebas, la web del laboratorio y los ADR 0032 a 0040.

## 4. Archivos modificados

Los de cada avance. Contrato de la API de 1.4.0 a 1.6.0, siempre compatible.

## 5. Dependencias

Ninguna dependencia de ejecución nueva en la fase salvo las del avance 1 (adaptador de Resend
sobre la biblioteca estándar) y las herramientas de activos (gltf-transform, meshoptimizer y
Draco, ya presentes).

## 6. Comandos exactos

La secuencia completa de importación está en la CI (`.github/workflows/ci.yml`) y en
[LOCAL_DEVELOPMENT](../setup/LOCAL_DEVELOPMENT.md): `seed_fictitious_content`,
`import_bodyparts3d_skeleton`, `import_bodyparts3d_body`, `import_z_anatomy`, `import_hra` e
`import_fma_relations`. Verificación: `pytest --cov`, `pnpm verify` y `pnpm e2e`.

## 7. Código

Documentado en los módulos y en los informes de avance.

## 8. Funcionamiento

El visor (`/viewer`) abre el esqueleto, el cuerpo de BodyParts3D, el de Z-Anatomy y el cuerpo
femenino del HRA; el atlas muestra las fichas con sus relaciones de FMA y su revisión pendiente;
el laboratorio (`/evaluations`) genera preguntas sobre esa anatomía, corrige y guarda los
resultados del estudiante.

## 9. Pruebas

| Suite                   | Resultado al cerrar la fase                            |
| ----------------------- | ------------------------------------------------------ |
| Backend                 | 391 pruebas, 97,17 % de cobertura                      |
| Web                     | 250 pruebas, 97,49 % sentencias y 87,43 % ramas        |
| Núcleo del visor        | 104 pruebas                                            |
| Herramientas de activos | 31 (1 omitida sin las fuentes de BodyParts3D)          |
| Cliente de la API       | 3 pruebas                                              |
| E2E                     | 48 por navegador en la CI (Chromium, Firefox y WebKit) |

## 10. Resultado esperado

Una plataforma con anatomía humana real navegable en 3D y un laboratorio de evaluación que la
usa, con todo el contenido trazable a sus fuentes y la revisión académica pendiente visible.

## 11. Posibles errores

Los de cada avance; en el laboratorio, `400 not_enough_content` cuando el alcance no da para
generar preguntas.

## 12. Cómo verificar que funciona

Con la pila de desarrollo y las importaciones: abrir los cuatro modelos en `/viewer`, buscar una
estructura en `/atlas` y hacer una práctica con relaciones y spotter en `/evaluations`.

## 13. Documentación actualizada

ADR 0032 a 0040, registro de procedencia, LICENSING, mediciones, API_SPECIFICATION, DATABASE,
ARCHITECTURE, 3D_ENGINE, SECURITY, TESTING, guía editorial, ACADEMIC_REVIEW, LOCAL_DEVELOPMENT,
ROADMAP, PROJECT_MASTER, CHANGELOG y README.

## Hallazgos

- **Errores en las fuentes, corregidos y documentados:** el crosswalk del HRA (venas dadas como
  arterias, lados cambiados), el cerebro de Allen reflejado y los nombres cruzados de los
  ligamentos redondos.
- **Lo que las fuentes no tienen:** FMA no describe las acciones musculares y su cobertura es
  desigual (por ejemplo, el bíceps braquial no tiene origen, inserción ni inervación en FMA);
  778 estructuras reales no tienen región asignada.
- **Calidad de los datos curados** visible ahora en las preguntas (tildes y concordancias de
  nombres de la TA2 de Z-Anatomy, algún tipo y alguna región discutibles): pendiente de la
  revisión académica.

## Cambios de plan y decisiones

- Toda la anatomía de las fuentes antes que las evaluaciones (decisión del 15-12-2026).
- FMA como fuente de las relaciones; Z-Anatomy para uso académico; el HRA para la anatomía
  femenina; fuera OpenStax.
- Preguntas generadas desde datos verificables y casos clínicos como actividad editorial
  (ADR 0040).

## Propuestas pendientes de confirmación por el revisor académico

RA-17 a RA-28 ([registro](../anatomy/ACADEMIC_REVIEW.md)): la curación de cada modelo, las
relaciones de FMA, los aspectos de la revisión, las reglas del laboratorio, la regla de dominio y
los casos clínicos reales.

## Decisiones pendientes del responsable del proyecto

- Designar a la persona revisora académica (médico anatomista o docente de Anatomía Humana).
- Aprobar las fichas de procedencia de los modelos (las aprueba un administrador del sistema).
- Cuenta y dominio verificado de Resend antes de abrir el registro.
- Obligaciones de CC BY-SA 4.0 de Z-Anatomy antes de distribuir la aplicación.
- Fuente verificable de las acciones musculares.
- Placenta como modelo aparte, si se quiere.
- Evaluaciones reales que publicar y autores y revisores de los casos clínicos.
- Equipos de referencia para medir los FPS (ADR 0027).
- Autorizar la Fase 7.

## Limitaciones de la verificación

- Las mediciones de rendimiento usan WebGL por software: valen los pesos, la memoria y los
  tiempos, no los FPS.
- La verificación en Windows 11 de la Fase 1 sigue pendiente del equipo.

## Siguiente paso

Revisión de la fase por el responsable del proyecto, sus decisiones pendientes y, si procede,
autorización de la Fase 7 (aplicación móvil).
