# Informe de avance 5 de la Fase 6: el laboratorio de evaluación

> Fecha: 21 de diciembre de 2026. Entregable de la Fase 6 según el documento maestro: «Spotter.
> Cuestionarios. Casos clínicos. Resultados. Estadísticas. Entregable: laboratorio de
> evaluación». Plan del responsable del proyecto (15-12-2026): terminar antes la anatomía y
> después las funcionalidades. Estructura según la metodología obligatoria (sección 23). Las
> cifras proceden de la última ejecución completa en el entorno de desarrollo (Linux).

## Resumen

| Objetivo (módulo 08 y Fase 6)               | Resultado                                                                                                                                                                                              |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Selección múltiple por sistema y por región | **Hecho.** Preguntas generadas desde la clasificación publicada de cada estructura; los distractores de región no son la región, sus antepasados ni sus subregiones                                    |
| Preguntas de relaciones                     | **Hecho.** Desde las relaciones de FMA publicadas (inervación, irrigación, drenaje, ramas, articulaciones, origen e inserción), en los dos sentidos; 1378 preguntas posibles con toda la anatomía real |
| Identificación 3D                           | **Hecho.** «Señala X en el modelo 3D», con un clic en un visor sin nombres; 1044 estructuras posibles en el cuerpo de BodyParts3D                                                                      |
| Spotter                                     | **Hecho.** Estructura resaltada y nombre escrito; estaciones con tiempo aplicado por el servidor; se aceptan los nombres y sinónimos publicados en español e inglés                                    |
| Exámenes temporizados y retroalimentación   | **Hecho.** Modo práctica (corrección tras cada respuesta) y examen (al terminar), plazo y tiempo por estación en el servidor; explicación, fichas y fuentes en cada corrección                         |
| Casos clínicos                              | **Hecho como funcionalidad.** Tipo de actividad editorial con revisión académica, resuelto en el laboratorio; solo hay un caso FICTICIO (no hay casos reales redactados ni revisados)                  |
| Resultados y estadísticas                   | **Hecho.** Puntuación y aprobado, revisión de cada pregunta, aciertos por tipo, sistema y región, errores frecuentes, historial y estructuras **dominadas** (tres respuestas correctas seguidas)       |

Ninguna pregunta la redacta una persona ni una IA: salen de datos publicados y verificables, y
heredan su revisión académica **pendiente** (RA-26 a RA-28).

## 1. Objetivo

Entregar el laboratorio de evaluación del documento maestro con la anatomía real ya publicada,
sin inventar contenido: preguntas verificables, corrección fiable y estadísticas útiles para el
estudiante.

## 2. Descripción técnica

- **Decisión** ([ADR 0040](../decisions/0040-laboratorio-de-evaluacion.md)): las preguntas se
  generan desde el contenido publicado (no hay redactores ni revisores para un banco propio, y
  uno escrito por la IA incumpliría el ADR 0025).
- **Generación** (`apps/assessments/generation.py`): carga el contenido publicado (real o
  ficticio, nunca mezclado; sin lo devuelto para corrección), el alcance (sistemas y regiones con
  sus subregiones) y los nodos verificados del modelo elegido; alterna los tipos pedidos sin
  repetir estructura y sortea con una semilla guardada en el intento. Distractores del mismo
  tipo que no son respuestas correctas ni sus parientes (partes, tipos, ramas y troncos); en las
  relaciones, además, de **otra región** que la estructura preguntada, porque que falte una
  relación en FMA no prueba que sea falsa. Sin distractores suficientes, la pregunta no se
  genera.
- **Intentos** (`services.py`): preguntas congeladas con su clave (que no sale del servidor), su
  retroalimentación y la clasificación de la estructura; corrección en el servidor; práctica con
  respuesta definitiva, examen con respuestas que cambian hasta terminar; plazo del examen y
  tiempo de cada estación con 5 s de margen para la red.
- **Spotter** (`normalize.py`): comparación sin mayúsculas, tildes, signos ni artículos; las
  palabras de lado se ignoran solo si ningún nombre aceptado las lleva; sin coincidencia
  aproximada.
- **Dominio** (`progress`): nivel `MASTERED` con tres respuestas correctas seguidas y vuelta al
  nivel anterior con un fallo; completar una actividad ya no baja una estructura dominada.
- **Casos clínicos:** tipo de actividad `CASE` (`clinical_cases`, `clinical_questions`) en el
  flujo editorial común; la API pública no muestra respuestas ni explicaciones; se resuelven como
  intento.
- **API** (contrato 1.6.0, compatible): `/api/v1/assessments/` (evaluaciones, intentos,
  preguntas, terminar, estadísticas) y `/api/v1/learning/cases/`.
- **Web** (`features/assessments`): `/evaluations`, el intento con cronómetros, opción
  múltiple, visor del examen (diferido: solo se descarga si hay preguntas 3D), resultados y
  `/evaluations/statistics`; los casos en Aprendizaje y en el laboratorio.

## 3. Archivos creados

- Backend: `apps/assessments/` (`models.py`, `choices.py`, `generation.py`, `normalize.py`,
  `services.py`, `admin.py`, `urls.py`, `api/`, migraciones 0001 y 0002); migraciones
  `progress.0002`, `learning.0004`, `anatomy.0007` y `review.0002`; pruebas
  `tests/assessments/` y `tests/learning/test_clinical_cases.py`.
- Web: `src/features/assessments/` (páginas, componentes, API, textos y pruebas),
  `src/i18n/messages/assessments.{es,en}.ts` y `src/test/assessments.ts`.
- E2E: `tests/e2e/specs/assessments.spec.ts`.
- Documentación: ADR 0040 y este informe.

## 4. Archivos modificados

- Backend: `learning` (modelos, validación, instantáneas, proyección, editorial, admin y API),
  `progress` (nivel dominada, contadores y servicios), `anatomy/choices.py`,
  `seed_fictitious_content` (dos evaluaciones y un caso ficticios), ajustes (aplicación,
  enumeraciones de OpenAPI, versión del contrato) y catálogo en español.
- Cliente: esquema OpenAPI, tipos generados y exportaciones.
- Web: rutas, navegación, aprendizaje (tipo «caso clínico»), «Mi progreso» (dominadas), formatos
  numéricos por idioma y la etiqueta de la versión de desarrollo.
- E2E: auditoría de accesibilidad del laboratorio y recuento de citas de la biblioteca.

## 5. Dependencias

Ninguna nueva.

## 6. Comandos exactos

```bash
python manage.py migrate
python manage.py seed_fictitious_content --reset
python manage.py spectacular --validate --fail-on-warn --file ../../packages/api-client/openapi/schema.yaml
pnpm api:generate
pytest --cov
pnpm verify
pnpm e2e -- --trace off
```

## 7. Código

Las piezas clave están documentadas en su propio módulo: las reglas de los distractores en
`apps/assessments/generation.py`, la comparación del spotter en `normalize.py`, el ciclo del
intento en `services.py` y el visor del examen en
`apps/web/src/features/assessments/components/QuizViewer.tsx`.

## 8. Funcionamiento

El estudiante elige una evaluación publicada, un caso clínico o una práctica libre (tipos,
sistemas, regiones, modelo, número de preguntas, modo y tiempos). El servidor genera y congela
las preguntas; el estudiante contesta en el navegador (opciones, un clic en el modelo o el nombre
escrito) y el servidor corrige. En práctica ve la corrección al instante; en examen, al terminar
o al vencer el plazo. Cada respuesta cuenta para el dominio de la estructura preguntada y para
sus estadísticas.

## 9. Pruebas

| Suite                   | Resultado                                                                |
| ----------------------- | ------------------------------------------------------------------------ |
| Backend                 | 391 pruebas, cobertura 97,17 % (umbral 90 %)                             |
| Web                     | 250 pruebas, 97,49 % sentencias y 87,43 % ramas (umbral 85 %)            |
| Núcleo del visor        | 104 pruebas                                                              |
| Herramientas de activos | 31 (1 omitida sin las fuentes de BodyParts3D)                            |
| Cliente de la API       | 3 pruebas                                                                |
| E2E                     | 48 por navegador (31 de accesibilidad); CI en Chromium, Firefox y WebKit |

Nuevas: generación (reglas de distractores, alcance, semilla, simetría, cadenas de ramas,
nombres del spotter), API de intentos (privacidad, plazos, estaciones, dominio, estadísticas),
validación y administración de las evaluaciones, casos clínicos (envío, publicación sin
respuestas, resolución), páginas y visor del examen en la web y la E2E del laboratorio.

## 10. Resultado esperado

`/evaluations` muestra las evaluaciones publicadas, los casos clínicos y, con sesión, la práctica
libre; cada intento corrige en el servidor y deja sus resultados en
`/evaluations/statistics` y el dominio en «Mi progreso».

## 11. Posibles errores

- `400 not_enough_content`: el alcance elegido no da para ninguna pregunta (por ejemplo, una
  región sin estructuras de ese tipo o relaciones sin distractores verificables).
- `409 station_closed` o `attempt_closed`: se acabó el tiempo de la estación o del examen.
- Sin WebGL, las preguntas 3D no se pueden contestar (cuentan como no contestadas).

## 12. Cómo verificar que funciona

Con la pila de desarrollo y los datos importados, abre `/evaluations`, inicia sesión, empieza
una práctica con relaciones y spotter sobre el esqueleto real, contesta y termina; después abre
`/evaluations/statistics`. El caso FICTICIO está en `/learning/cases/ficticio-caso-nervio`.

## 13. Documentación actualizada

ADR 0040 (e índice), API_SPECIFICATION (1.6.0), DATABASE, ARCHITECTURE, 3D_ENGINE, SECURITY,
TESTING, EDITORIAL_GUIDE (evaluaciones y casos clínicos), ACADEMIC_REVIEW (RA-26 a RA-28),
LOCAL_DEVELOPMENT, ROADMAP, PROJECT_MASTER, CHANGELOG y README.

## Hallazgos

- **Calidad de los datos curados que ahora ve el estudiante en las preguntas** (pendiente de
  revisión académica, RA-23 a RA-25): nombres en español sin tilde de la TA2 de Z-Anatomy
  («Elevador del angulo de la boca», «Nodos iliacos externos mediales»), concordancia («Ramo
  profunda del nervio ulnar»), algún nombre latino en la columna española («Nodi postaortici»),
  partes de hueso tipadas como órgano («Cóndilo lateral del fémur») y regiones discutibles
  (nódulos submentonianos en la cabeza). El laboratorio los muestra tal cual, con la revisión
  pendiente visible; corregirlos es tarea de la revisión.
- **778 de las 2415 estructuras reales no tienen región** (sobre todo arterias y venas): no dan
  preguntas de región ni pueden ser distractores de relación, porque sin región no se puede
  comprobar que no cumplan la relación.
- **Dos fallos de la CI corregidos:** una prueba contaba una estructura por pregunta aunque el
  sorteo puede repetir la misma en dos intentos, y la cobertura de ramas de la web bajó del
  85 % hasta probar el visor del examen.

## Cambios de plan y decisiones

- Preguntas generadas desde datos verificables, no un banco redactado (ADR 0040).
- En las relaciones, distractores de otra región: menos preguntas, pero ninguna afirma como
  falso algo que FMA solo omite.
- Los casos clínicos son un tipo de actividad (`CASE`) que se resuelve en el laboratorio, en vez
  de una aplicación `clinical` aparte: reutilizan el flujo editorial y la revisión académica.
- Evaluación formativa: los modelos públicos llevan los nombres de las estructuras; los exámenes
  vigilados quedan para la Fase 8.

## Propuestas pendientes de confirmación por el revisor académico

RA-26 (reglas de las preguntas, distractores y nombres del spotter), RA-27 (regla de dominio) y
RA-28 (cada caso clínico real antes de publicarse), además de los pendientes anteriores.

## Decisiones pendientes del responsable del proyecto

- Qué evaluaciones reales publicar (tipos, alcance, modelo, tiempos y porcentaje para aprobar):
  el equipo editorial las configura en la administración; hoy solo hay dos FICTICIAS.
- Quién redacta los casos clínicos reales y quién los revisa.
- Si los exámenes institucionales vigilados (Fase 8) necesitan modelos sin nombres.
- Las pendientes de los avances anteriores (procedencia del HRA, fuente de las acciones
  musculares, revisor académico, cuenta de Resend y dispositivos de referencia).

## Limitaciones de la verificación

- Las E2E usan WebGL por software y comprueban el flujo, no la dificultad de las preguntas 3D
  con estructuras pequeñas en un cuerpo entero.
- La corrección del spotter no admite plurales ni erratas: es deliberado (no aceptar estructuras
  distintas), pero un estudiante que escribe «ovarios» falla.

## Siguiente paso

Cerrar la Fase 6 con su [informe final](PHASE_6_REPORT.md) y las decisiones pendientes del
responsable.
