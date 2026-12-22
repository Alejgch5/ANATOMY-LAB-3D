# 0048. Planes Free, Plus e Institution y permisos premium

- Estado: Aceptada (propuesta técnica; qué contenido real es Plus lo decide el responsable)
- Fecha: 2026-12-22

## Problema

La Fase 9 entrega el modelo de negocio freemium de la sección 13 del documento maestro:

- **FREE**: contenido anatómico fundamental, exploración 3D básica, fichas, búsqueda,
  cuestionarios y progreso básico.
- **PLUS**: disección avanzada, herramientas avanzadas, contenido complementario, casos
  clínicos ampliados, tutor ampliado, descargas sin conexión ampliadas y estadísticas
  avanzadas.
- **INSTITUTION**: panel docente, cursos, grupos, evaluaciones institucionales, informes,
  administración de usuarios y herramientas académicas.

Las reglas son claras: no bloquear el contenido anatómico fundamental, respetar las licencias
de los modelos ([LICENSING](../LICENSING.md#compartir-igual-sa-y-modelo-de-negocio)) y
autorizar en el backend, no solo ocultando botones. Falta decidir qué bloquea Plus en concreto,
cómo se calculan los permisos y qué se hace con lo que aún no existe (el tutor, por ejemplo).

## Alternativas

1. **Bloquear funciones del visor en el navegador.** Descartada: el visor y los modelos son
   públicos (ADR 0016), así que un bloqueo en el navegador no autoriza nada. Además, la
   licencia CC BY-SA de Z-Anatomy prohíbe medidas técnicas que restrinjan sus modelos.
2. **Bloquear contenido anatómico (modelos, fichas o regiones) para Plus.** Descartada: lo
   prohíbe el documento maestro, y la licencia SA exige revisión legal.
3. **Permisos por función calculados en el servidor** sobre actividades y datos propios de la
   plataforma, con un catálogo de funciones único para la API, la web y la app.

## Decisión

Alternativa 3.

- **Catálogo en el código** (`apps/subscriptions/plans.py`): planes, funciones y su estado.
  Las funciones que aún no existen figuran como **«próximamente»** y no bloquean nada: tutor
  ampliado, disección avanzada, herramientas avanzadas y descargas ampliadas. Esas cuatro están
  pendientes de definición del producto.
- **Funciones Plus que se aplican ya:**
  - **Contenido complementario y casos clínicos ampliados.** Cada actividad publicada tiene un
    acceso, `FREE` (por defecto) o `PLUS`, que fija la edición. Sin Plus, la API devuelve la
    actividad como **muestra**: título, resumen, nivel y estructuras clave, con `locked: true`
    y sin pasos, preguntas ni objetivos. Guardar su progreso o resolver el caso responde `403`
    con el código `plus_required`. Las fichas y los modelos que usa siguen siendo públicos.
  - **Estadísticas avanzadas.** El total, los aciertos, los tipos de pregunta, el dominio y los
    intentos son gratuitos. Por sistema, por región y los errores frecuentes son Plus: sin él,
    llegan vacíos con `advanced_locked: true`.
- **Funciones Institution**: la licencia institucional da acceso a lo de la Fase 8
  ([ADR 0050](0050-licencias-institucionales.md)).
- **Quién tiene Plus**:
  - una suscripción individual en vigor;
  - una concesión manual de la administración del sistema (becas, revisión, pruebas);
  - ser miembro de una institución cuya licencia incluye Plus (opción de cada licencia);
  - ser personal de la plataforma (administración del sistema, edición anatómica y revisión
    académica: `source: STAFF`), que necesita ver el contenido Plus completo para editarlo y
    revisarlo.

  El orden es suscripción, institución, personal y, si no hay nada, Free: `source` dice de
  dónde viene.

- **Una sola fuente** (`entitlements.py`) responde «¿tiene esta persona esta función?». La
  usan la API, las vistas y las pruebas. La web y la app reciben la lista de funciones y el
  `locked` de cada recurso; solo muestran lo que el servidor ya decide.

## Justificación

- Nada fundamental queda detrás del pago: el atlas, el visor, las fichas, la búsqueda, el
  laboratorio y el progreso siguen abiertos.
- Plus solo cierra material propio de la plataforma (actividades que la edición marca) y
  análisis de los datos del propio estudiante. No toca los modelos de terceros, así que no
  aplica medidas técnicas sobre contenido SA. La revisión legal sigue siendo necesaria antes
  de cobrar.
- La muestra deja ver qué ofrece Plus sin entregar el contenido.

## Consecuencias

- Contrato de la API 1.9.0, compatible: `access` y `locked` en las actividades,
  `advanced_locked` en las estadísticas y los endpoints de `/api/v1/billing/`.
- Los datos FICTICIOS incluyen una actividad Plus de ejemplo (la lección de las capas) para
  probar el bloqueo de principio a fin.
- Qué actividades reales son Plus es una decisión editorial y del responsable. Hasta entonces,
  todo el contenido real es `FREE`.
- Si un docente añade a un curso una actividad Plus y la licencia no incluye Plus, sus
  estudiantes la ven bloqueada. La web lo avisa al docente.
