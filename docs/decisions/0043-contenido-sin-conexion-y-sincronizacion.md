# 0043. Contenido sin conexión por modelo 3D y sincronización del progreso

- Estado: Aceptada
- Fecha: 2026-12-21

## Problema

El módulo 12 del documento maestro pide descarga de modelos y de fichas, almacenamiento local,
sincronización, control de versiones, gestión del espacio y eliminación de lo descargado; la
sección 4.3, contenido descargable y sincronización en el móvil; y los criterios de aceptación,
«funcionamiento sin conexión parcial».

Tres reglas condicionan el diseño:

- Las respuestas correctas de las evaluaciones nunca salen del servidor (ADR 0040).
- La licencia CC BY-SA de Z-Anatomy prohíbe medidas tecnológicas (cifrado o DRM) que impidan
  ejercer sus derechos, y exige mostrar la atribución ([LICENSING](../LICENSING.md)).
- El espacio del dispositivo es limitado.

Tamaños medidos el 21-12-2026: el modelo de nivel bajo pesa de 0,7 a 6,9 MB, y las fichas de sus
estructuras con sus relaciones, de 0,9 a 7,4 MB en JSON (de 36 a 267 KB comprimidas). Las
fichas se generan en 0,08 a 0,53 s.

## Alternativas

1. **Paquetes por modelo 3D** (elegida): el modelo, su manifiesto, las fichas de sus estructuras,
   los catálogos y las actividades de ese modelo, con una versión de contenido.
2. **Persistir la caché de la API** (lo ya visitado): sencillo, pero sin control de versiones,
   sin gestión de espacio y sin cubrir lo que no se ha visitado; no sirve para los modelos.
3. **Réplica local de todo el contenido publicado**: máxima cobertura, pero decenas de MB que
   pocos necesitan y una replicación compleja.

## Decisión

### Paquetes

- Un paquete por **modelo 3D aprobado**: el archivo del modelo (nivel bajo; medio si el usuario
  lo elige), su manifiesto y un **contenido** con:
  - las fichas completas de las estructuras del modelo, con jerarquía, revisión académica y
    relaciones (las que tienen los dos extremos publicados);
  - los catálogos de sistemas, regiones y tipos de relación;
  - las actividades de aprendizaje publicadas del modelo (lecciones, recorridos y disecciones);
  - la atribución y la licencia del modelo.
- Se aplican las mismas reglas que en la web: el contenido FICTICIO solo se ofrece donde la web
  lo muestra.
- API (`/api/v1/offline/`):
  - `packs/` lista los paquetes con su versión y tamaño;
  - `packs/{id}/` da el descriptor: archivos con URL, tamaño y SHA-256;
  - `packs/{id}/content/` sirve el contenido en JSON comprimido.
- **Versión del contenido**: el SHA-256 del JSON canónico del contenido. Se calcula una vez por
  estado de publicación y se guarda en la caché. La versión del modelo es la del activo, con el
  SHA-256 de cada archivo.

### En el dispositivo

- **Almacenamiento**: la carpeta de documentos de la app, con un índice JSON de lo descargado.
  Sin cifrado propio: el contenido es público y la licencia SA no lo permite. El sistema
  operativo aísla la carpeta de otras apps.
- **Integridad**: cada archivo descargado se comprueba con su SHA-256. Si no coincide se borra
  y se informa.
- **Control de versiones**: la app compara versiones al abrir las descargas y al recuperar la
  conexión, y ofrece actualizar solo lo que cambió (si cambian las fichas, no vuelve a bajar el
  modelo).
- **Gestión del espacio**:
  - tamaño de cada paquete y del total, y espacio libre del dispositivo;
  - una descarga no empieza si no cabe con margen;
  - se puede borrar un paquete o todo.
- **Modelos sin descargar**: los que se abren con conexión se guardan en una caché aparte con
  límite, que se vacía sola.
- **Sin conexión funcionan**:
  - el atlas por sistemas y regiones, la búsqueda y las fichas del paquete;
  - el visor 3D del modelo descargado;
  - las actividades del paquete, con su progreso.
- **Necesitan conexión**:
  - cuestionarios y casos clínicos (la corrección está en el servidor);
  - estadísticas, registro y cuenta.

### Sincronización del progreso

- El progreso de las actividades hecho sin conexión (paso visto y actividad completada) se guarda
  en una **cola local** con un identificador único por evento y su fecha. La cola es por usuario:
  solo se envía con la sesión de quien la generó.
- Al recuperar la conexión (y al abrir la app) se envía en lotes a
  `POST /api/v1/progress/sync/`, que es **idempotente** (el mismo identificador no se aplica dos
  veces).
- El servidor aplica los eventos en orden, con su fecha: no admite fechas futuras ni de más de
  30 días atrás.
- La respuesta da el resultado de cada evento: aplicado, repetido o rechazado con su motivo.
  Los motivos son actividad retirada, paso inexistente o versión distinta.
- Un paso visto de una versión distinta de la publicada se rechaza. Completar una actividad se
  acepta mientras siga publicada, aunque haya cambiado de versión, con la regla de siempre: sus
  estructuras clave pasan a «estudiadas» (ADR 0031).

## Justificación

- Un modelo es la unidad con la que se estudia en el móvil: el visor necesita el modelo y las
  fichas de lo que se puede tocar en él.
- Los tamaños medidos caben en cualquier dispositivo actual: el paquete más grande pesa unos
  7 MB con el modelo de nivel bajo.
- La versión por hash es exacta (cambia si cambia el contenido) y barata de comparar.
- La cola idempotente tolera reintentos y cortes de red sin duplicar progreso.

## Consecuencias

- El contrato de la API añade el módulo `offline` y `progress/sync` (versión menor nueva).
- Las actividades de aprendizaje reales todavía no existen (solo las FICTICIAS de desarrollo):
  hasta que haya contenido editorial, el aprendizaje sin conexión se comprueba con ellas.
- Las evaluaciones no funcionan sin conexión. Es una consecuencia aceptada de no enviar las
  respuestas al dispositivo.
- La atribución viaja en el paquete y la app la muestra sin conexión.
