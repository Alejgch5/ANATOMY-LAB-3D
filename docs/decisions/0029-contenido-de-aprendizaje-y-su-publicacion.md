# 0029. Contenido de aprendizaje: lecciones, recorridos y disecciones, y su publicación

- Estado: Aceptada
- Fecha: 2026-12-13

## Problema

La Fase 5 pide la biblioteca, las lecciones, la disección y los recorridos. Hay que decidir cómo
se modelan estas actividades, cómo pasan por el flujo editorial con revisión humana
(ADR 0012 y 0025), cómo se sirven a la web y cómo se relacionan con el contenido anatómico, las
imágenes y la bibliografía. Los cursos institucionales son de la Fase 8.

## Alternativas

1. **Un único modelo con un campo JSON de pasos:** sencillo, pero pierde las claves ajenas
   (las estructuras y las imágenes de un paso no se pueden validar ni consultar).
2. **Herencia multitabla** (`LearningItem` común y una tabla por tipo con sus pasos): datos
   comunes en un solo sitio y pasos con claves ajenas reales.
3. **Tres modelos independientes:** duplica los campos comunes, la validación y la publicación.

## Decisión

Opción 2:

- **Actividad común** (`learning_items`): tipo, slug, títulos y resúmenes (es/en), nivel
  (introductorio, intermedio, avanzado), minutos estimados, región, modelo 3D, estructuras
  clave (ordenadas) y citas bibliográficas con su localizador. Hereda el estado editorial y la
  marca de contenido ficticio.
- **Tipos:**
  - **lección** (`lessons`): objetivos y secciones con texto, imagen opcional y escena;
  - **recorrido guiado** (`guided_tours`): paradas sobre una estructura, con texto y escena;
  - **disección guiada** (`dissection_guides`): pasos con instrucciones, las estructuras que se
    retiran y las que hay que identificar.
- **Escenas** del visor en cada paso (ADR 0030).
- **Imágenes:** activos de tipo `IMAGE` con texto alternativo y pie bilingües. Para aprobarlas
  se exige el texto alternativo en español. Nunca llegan al visor 3D: el manifiesto y los
  modelos 3D de una estructura solo sirven `MODEL_3D`.
- **Flujo editorial común** (ADR 0012): las actividades se registran en el motor editorial
  (`apps/learning/editorial.py`) con sus requisitos para enviar a revisión: texto completo,
  estructuras publicadas, modelo e imágenes aprobados, escenas válidas cuyas estructuras están
  en el modelo, y sin contenido ficticio en una actividad real. El criterio anatómico, incluido
  el **orden de una disección**, lo aporta la revisión humana (ADR 0025); la validación no lo
  sustituye.
- **Publicación por instantáneas:** al publicar se guarda la versión en `content_versions` y
  se proyecta en `published_learning_items`, que es lo único que lee la API. La instantánea es
  autosuficiente: lleva los nombres publicados de las estructuras y la escena efectiva de cada
  paso.
- **Biblioteca:**
  - **glosario** (`published_terms`): los nombres publicados de las estructuras en los tres
    idiomas, con su tipo (preferente, sinónimo, epónimo...), índice alfabético y búsqueda;
  - **bibliografía citada** (`published_citations`): qué estructuras, relaciones y actividades
    publicadas citan cada fuente;
  - **imágenes** aprobadas con su licencia y su atribución.

  Las tres son proyecciones que mantiene la publicación, como el resto del contenido.

- **API pública** de lectura (contrato 1.4.0): `/learning/items/` (con filtros por tipo,
  nivel, región, estructura y texto), `/learning/{lessons|tours|dissections}/` y sus detalles
  por slug, `/anatomy/terms/` (y su índice) y `/references/sources/`. Las actividades son
  públicas, como el atlas (ADR 0016); el progreso exige sesión (ADR 0031).
- **Textos sin formato:** los párrafos se separan con una línea en blanco. No se admite HTML ni
  Markdown, para no abrir una vía de XSS ni depender de un editor de texto enriquecido.
- **Web:** catálogo `/learning`, página de cada actividad (`/learning/:tipo/:slug`), legible
  entera sin 3D, biblioteca `/library` y «Aprende más» en la ficha de cada estructura.

## Justificación

Las claves ajenas permiten validar antes de publicar y saber qué actividades usan una
estructura o una fuente. Las proyecciones mantienen la API pública rápida y aislada de los
borradores, como en el atlas. Que la actividad se lea sin 3D cubre a quien no tiene WebGL o usa
un lector de pantalla.

## Consecuencias

- **Todo el contenido didáctico actual es FICTICIO** (dos lecciones, un recorrido y una
  disección) y la interfaz lo marca así. La disección ficticia **no es un protocolo de
  disección**.
- Añadir un tipo nuevo de actividad exige una tabla, su instantánea y su registro editorial;
  los cursos de la Fase 8 agruparán actividades existentes.
- Si una estructura deja de publicarse, las actividades que la usan conservan su instantánea
  hasta que se vuelvan a publicar.
