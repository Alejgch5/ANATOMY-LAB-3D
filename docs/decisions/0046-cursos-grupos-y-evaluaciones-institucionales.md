# 0046. Cursos, grupos y evaluaciones institucionales

- Estado: Aceptada
- Fecha: 2026-12-22

## Problema

El módulo 09 del documento maestro (aula virtual) enumera «Cursos. Docentes. Estudiantes.
Grupos. Lecciones. Actividades. Evaluaciones. Calificaciones», y la Fase 8 entrega una
«plataforma universitaria». Hay que decidir:

- qué contiene un curso y quién lo gestiona;
- para qué sirven los grupos;
- cómo se configuran y se protegen las evaluaciones de un curso;
- qué es una calificación sin inventar criterios pedagógicos.

Condiciones de fases anteriores:

- El contenido anatómico y didáctico pasa por el flujo editorial y la revisión académica
  (ADR 0012, 0025 y 0029).
- El laboratorio de evaluación genera las preguntas desde el contenido publicado y corrige en
  el servidor (ADR 0040).
- El ADR 0040 dejó escrito que los exámenes institucionales necesitarían «modelos sin nombres y
  otras medidas».

## Alternativas

**Contenido de los cursos**

1. Lecciones redactadas por cada docente. Saltan el flujo editorial y la revisión académica.
2. Actividades publicadas de la plataforma y evaluaciones configuradas por el docente.

**Grupos**

1. Grupos de la institución (cohortes), que se inscriben en cursos.
2. Grupos dentro de cada curso (comisiones o prácticas), para organizar a los estudiantes y
   dirigir actividades.

**Integridad de las evaluaciones del curso**

1. Modelos 3D sin nombres para los exámenes.
2. Medidas del servidor (ventana, tiempo, intentos y resultados diferidos) y supervisión
   presencial para los exámenes que cuentan.

## Decisión

### Cursos

- Tabla `courses`: institución, título, código de la asignatura, periodo académico,
  descripción y estado.
  - **Borrador**: solo lo ven sus docentes.
  - **Activo**: lo ven sus estudiantes.
  - **Archivado**: solo lectura.
- Lo crea un docente o la administración de su institución. Quien lo crea queda como docente
  del curso, y se pueden añadir otros docentes de la misma institución. Siempre queda al menos
  uno.
- **Código de inscripción** de 8 caracteres, sin los que se confunden (0/O, 1/I/L). El docente
  puede activarlo, desactivarlo o generar otro. Con el código, un estudiante entra en el curso
  y en su institución (ADR 0045).
- `enrollments` guarda quién está en el curso, con qué papel (docente o estudiante) y en qué
  grupo.

### Grupos

Opción 2: `course_groups`, dentro de cada curso. Un estudiante está como mucho en un grupo del
curso. Un elemento del curso puede dirigirse a unos grupos (por ejemplo, una práctica con una
fecha para cada grupo); sin grupos, es para todo el curso. Las calificaciones y las estadísticas
se pueden filtrar por grupo.

### Contenido: módulos y elementos

- `course_modules`, ordenados, con título.
- `course_items`, ordenados dentro de cada módulo. Cada elemento es:
  - una **actividad publicada** (lección, recorrido, disección guiada o caso clínico): su
    progreso es el del estudiante en esa actividad (ADR 0031);
  - o una **evaluación del curso**: la configura el docente con el mismo motor del laboratorio
    (tipos de pregunta, sistemas, regiones, modelo 3D, número de preguntas, modo, tiempo y
    porcentaje para aprobar).
- Cada elemento puede tener:
  - fecha de apertura y fecha límite;
  - indicaciones del docente, marcadas como suyas;
  - los grupos a los que va dirigido.
- No hay lecciones redactadas por los docentes: necesitarían el flujo editorial y la revisión
  académica (opción 1 descartada).
- Los cursos de una institución real solo usan contenido real, y los de una FICTICIA, solo
  contenido FICTICIO.

### Evaluaciones del curso

- Son evaluaciones del laboratorio (`assessments`) con alcance **COURSE**: no aparecen en la
  lista pública ni se pueden empezar desde ella.
- Solo las empiezan los estudiantes del curso a los que va dirigido el elemento, dentro de su
  ventana y con el número de intentos que fije el docente (sin límite si no fija ninguno).
- El plazo de un intento no pasa de la fecha límite del elemento.
- **Resultados**: según el modo (en práctica, tras cada respuesta; en examen, al terminar) o
  **al cerrar la ventana**. En ese caso, el estudiante ve que ha entregado, pero no la
  puntuación ni las respuestas correctas hasta la fecha límite. Así se reduce que se pasen las
  respuestas durante el examen.

### Calificaciones

- Por estudiante y elemento:
  - en las actividades, el estado: sin empezar, en curso (con el paso) o completada (con la
    fecha y si fue después de la fecha límite);
  - en las evaluaciones, los intentos, la mejor puntuación y si aprobó.
- **No se calcula una nota final ponderada**: los pesos y los criterios son decisión de cada
  docente y de su universidad. Las calificaciones se exportan en CSV.

### Estadísticas

- **Del curso**, para sus docentes:
  - por elemento, cuántos lo empezaron y lo completaron, la puntuación media y el porcentaje de
    aprobados;
  - de las respuestas a las evaluaciones del curso, aciertos por tipo de pregunta, sistema y
    región, y las estructuras más falladas.
- **De la institución**, para su administración: miembros por rol, cursos por estado,
  estudiantes inscritos y activos y, por curso, la participación y la puntuación media. Solo
  cifras agregadas (ADR 0047).

### Integridad: evaluaciones no vigiladas

Se revisa la medida que dejó escrita el ADR 0040. **Quitar los nombres de los modelos no basta.**

- La geometría de un modelo de examen sería idéntica a la del modelo público. Por eso cada
  malla se empareja con su nombre comparando sus datos binarios o su forma.
- Generar en cada intento una geometría distinta no es viable con modelos de 11 MB.
- Y un examen en línea sin vigilancia es, de hecho, a libro abierto: el atlas está en la
  pestaña de al lado.

Se aplican las medidas del servidor:

- ventana de apertura;
- tiempo límite;
- número de intentos;
- preguntas sorteadas para cada intento;
- resultados al cerrar.

Además, los docentes ven cuándo empezó y terminó cada intento. Para un examen que cuente en la
nota, la recomendación es hacerlo con **supervisión presencial** (por ejemplo, en un aula de
informática). La app lo dice al configurar un examen.

## Justificación

- Usar las actividades publicadas y el motor del laboratorio mantiene la revisión académica y
  la trazabilidad de cada pregunta (ADR 0040). Los docentes organizan y evalúan, pero no
  publican afirmaciones anatómicas sin revisar.
- Los grupos dentro del curso son lo que necesitan la mayoría de las asignaturas (comisiones,
  turnos de prácticas) sin una estructura institucional que el documento maestro no describe.
- No inventar una nota final respeta que la calificación es competencia de cada universidad.

## Consecuencias

- Contrato de la API 1.8.0, compatible: `/api/v1/institutions/` y `/api/v1/courses/`.
- `assessments` gana el alcance (`scope`) y la hora a la que se pueden ver los resultados de un
  intento (`results_available_at`), sin depender de los cursos.
- Lo que el estudiante hace en un curso se suma a su progreso general: completar una actividad
  del curso es completarla en la plataforma.
- Queda fuera de esta fase: notificaciones, foros, integración con sistemas de gestión del
  aprendizaje (LTI) y exámenes vigilados.
