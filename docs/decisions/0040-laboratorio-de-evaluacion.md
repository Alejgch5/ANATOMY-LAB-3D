# 0040. Laboratorio de evaluación: preguntas desde datos verificados, intentos y estadísticas

- Estado: Aceptada (ampliada por el [ADR 0046](0046-cursos-grupos-y-evaluaciones-institucionales.md): evaluaciones del curso y resultados al cerrar el plazo; siguen sin vigilancia)
- Fecha: 2026-12-20

## Problema

La Fase 6 del documento maestro entrega el «laboratorio de evaluación»: spotter, cuestionarios,
casos clínicos, resultados y estadísticas. El módulo 08 pide selección múltiple, identificación
3D, spotter, preguntas por región, por sistema y de relaciones, exámenes temporizados y
retroalimentación; el módulo 10, estructuras dominadas y pendientes, errores frecuentes, historial
y estadísticas. El responsable decidió terminar antes la anatomía (decisión del 15-12-2026), y ya
lo está en las fuentes verificadas (ADR 0033 a 0039).

Dos reglas del proyecto condicionan el diseño: ningún contenido generado por IA se considera
validado sin revisión (ADR 0025) y la información desconocida no se sustituye por suposiciones.
No hay todavía preguntas redactadas y revisadas por especialistas.

## Alternativas

1. **Preguntas generadas desde los datos publicados y verificables** (elegida para la
   anatomía): cada pregunta sale de una estructura o una relación publicada y cita de dónde.
2. Un banco de preguntas redactadas: sin redactores ni revisión, quedaría vacío o, si las
   redactase la IA, sin validar.
3. Preguntas generadas por un modelo de lenguaje: inventaría enunciados y distractores sin una
   fuente verificable.

## Decisión

### Preguntas

- **Tipos** (todos de datos publicados): sistema de una estructura, región de una estructura,
  relaciones de FMA (inervación, irrigación, ramas, drenaje, articulaciones, origen e inserción),
  **identificación 3D** («señala X en el modelo», con un clic en el visor) y **spotter** («¿qué
  estructura está señalada?», con el nombre escrito).
- **Distractores:** estructuras publicadas del mismo tipo que no son respuestas correctas ni
  están emparentadas con una (parte, tipo, rama o tronco); en región, las que no son la región,
  sus antepasados ni sus descendientes. Que una relación falte en los datos no prueba que sea
  falsa, así que en las relaciones un distractor solo vale si **su región no coincide con la de
  la estructura preguntada** (ni la contiene ni está dentro de ella); se prefieren los de la misma
  zona del cuerpo (otra subregión del mismo miembro, por ejemplo). Solo se pregunta por la
  respuesta de una relación si es de un tipo que agrupa estructuras comparables (músculo, nervio,
  plexo, ganglio, hueso, cartílago, arteria, vena, ligamento, tendón, glándula o fascia). Sin
  distractores suficientes, la pregunta no se genera.
- **Procedencia:** cada pregunta guarda las citas de la relación (las aserciones de FMA) o de la
  ficha de la estructura, y su retroalimentación enlaza con las fichas. Hereda la revisión
  académica de esos datos: si está pendiente, la pregunta lo dice; lo devuelto para corrección
  por el revisor académico no se pregunta.
- **Solo contenido publicado y real**; lo ficticio solo entra si el modelo elegido es ficticio
  (datos de desarrollo).
- **Spotter:** la respuesta escrita se compara, sin mayúsculas, acentos, signos ni artículos
  iniciales, con los nombres publicados en español e inglés (preferidos, sinónimos, epónimos y
  abreviaturas; no los obsoletos). Las palabras de lado («izquierdo», «right») solo se descartan
  si ningún nombre aceptado las lleva. Sin coincidencia aproximada: aceptaría estructuras
  distintas de nombre parecido.

### Evaluaciones e intentos

- **Plantillas** («evaluaciones») que configura el equipo editorial: tipos de pregunta, alcance
  (sistemas, regiones, modelo 3D), número de preguntas, tiempo, modo y porcentaje para aprobar.
  No contienen afirmaciones anatómicas (las preguntas se generan), así que se publican con una
  marca, sin el flujo de cuatro ojos del contenido anatómico (ADR 0012).
- **Práctica libre:** el estudiante elige el alcance, los tipos y el número de preguntas.
- **Modos:** práctica (retroalimentación tras cada respuesta) y examen (al terminar). Examen
  temporizado: el plazo lo guarda y lo aplica el servidor; el spotter tiene además un tiempo por
  estación.
- **Intentos congelados:** las preguntas de un intento se guardan al empezar (con la semilla del
  sorteo), para que sus resultados no cambien aunque cambie el contenido. El servidor corrige:
  el cliente no recibe las respuestas correctas antes de contestar.
- **Resultados:** puntuación, aprobado o no y, por pregunta, la respuesta dada, la correcta y su
  explicación con enlaces a las fichas.
- **Estadísticas y dominio:** aciertos por tipo de pregunta, sistema y región; errores frecuentes;
  historial. Una estructura pasa a **dominada** cuando sus tres últimas respuestas son correctas,
  y vuelve a su nivel anterior (estudiada o vista) con un fallo (regla explicable, no un modelo
  opaco; ADR 0031).
- **Datos personales:** intentos, respuestas y estadísticas solo los consulta su titular (en la
  Fase 8, sus docentes); guardarlos exige el correo confirmado cuando el registro está abierto
  (ADR 0034).

### Casos clínicos

Son contenido redactado: un tipo de actividad más (`CASE`, tablas `clinical_cases` y
`clinical_questions`) que va por el flujo editorial y la revisión académica como las demás
(ADR 0029): una presentación clínica y preguntas de opción múltiple (de tres a cinco opciones,
una correcta) con su explicación y, si se quiere, la estructura de la que tratan. La versión
publicada guarda las respuestas, pero la API pública no las muestra: se resuelven como un intento
del laboratorio (en práctica), que revela la explicación y las fuentes del caso al contestar y
cuenta para el dominio de la estructura. Hasta que haya casos reales redactados y revisados, solo
hay casos **FICTICIOS** de desarrollo, marcados como tales.

## Justificación

- Las preguntas generadas desde los datos publicados son verificables (cada respuesta correcta
  remite a una relación de FMA o a una ficha publicada) y cubren toda la anatomía real sin esperar
  a un banco redactado; un banco vacío no entrega el laboratorio y uno escrito por la IA
  incumpliría el ADR 0025.
- Congelar las preguntas del intento y corregir en el servidor hace que los resultados sean
  reproducibles y que el cliente no tenga la respuesta antes de contestar.
- La regla de dominio, sencilla y visible, sigue el criterio del ADR 0031 (niveles explicables
  y propuestas técnicas que el revisor académico puede cambiar).

## Consecuencias

- El laboratorio funciona con toda la anatomía real publicada sin redactar ni inventar
  preguntas; su calidad depende de la de los datos, que siguen pendientes de revisión académica
  (y así lo dicen las preguntas).
- **Evaluación formativa, no vigilada:** el manifiesto y los GLB de los modelos son públicos y
  contienen los nombres de las estructuras, así que un estudiante con herramientas de desarrollo
  podría encontrar la respuesta de una pregunta 3D. Los exámenes institucionales (Fase 8)
  necesitarán modelos sin nombres y otras medidas.
- Las preguntas redactadas por especialistas (banco propio) y los casos clínicos reales quedan
  para cuando haya autores y revisores; el modelo de datos ya los admite.
