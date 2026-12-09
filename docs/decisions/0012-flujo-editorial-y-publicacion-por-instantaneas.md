# 0012. Flujo editorial y publicación mediante instantáneas

- Estado: Aceptada
- Fecha: 2026-12-08

## Problema

El contenido sigue los estados DRAFT → UNDER_REVIEW → VERIFIED → PUBLISHED (→ DEPRECATED)
y cada publicación registra una versión (sección 17). Hay que corregir contenido publicado
sin que los estudiantes vean cambios sin revisar y sin que el contenido desaparezca
mientras se revisa: más adelante lo referenciarán cuestionarios y casos clínicos.

## Alternativas

1. **Editar en el sitio y despublicar mientras se revisa:** simple, pero el contenido
   desaparece y rompe las referencias de otros módulos.
2. **Copias de borrador y publicada en las mismas tablas:** duplica filas hijas y complica
   las claves foráneas.
3. **Tablas «vivas» para editar y un modelo de lectura publicado** que se regenera al
   publicar desde una instantánea inmutable.

## Decisión

- Unidades editoriales: la **estructura** (con sus nombres, pertenencias, jerarquía hacia
  sus padres, detalles, accidentes, variantes, identificadores y citas) y la **relación**
  (con sus citas).
- Acciones: enviar, retirar el envío, pedir cambios, verificar, publicar, iniciar una
  revisión, retirar y reactivar (`apps/core/editorial.py`).
  - Quien verifica no puede ser quien envió (cuatro ojos).
  - Pedir cambios y retirar exigen una nota.
- Al **publicar**:
  - se guarda una instantánea inmutable en `content_versions`;
  - se actualizan las tablas de lectura `published_structures`, `published_hierarchy`,
    `published_variants` y `published_relationships`;
  - la unidad queda `is_live`.
- **Iniciar una revisión** devuelve la copia de trabajo a borrador. Los estudiantes siguen
  viendo la versión publicada hasta la siguiente publicación.
- **Retirar** elimina la unidad de las tablas de lectura y deja otra instantánea en el
  historial.
- La API pública solo consulta las tablas de lectura. Una relación solo es visible si sus
  dos extremos están publicados.
- Solo se borra lo que nunca se publicó.

## Justificación

Separa con claridad el trabajo editorial de lo visible y conserva cada versión publicada
tal como se aprobó. Además, permite seguir editando sin interrumpir a los estudiantes.

## Consecuencias

- Las tablas de lectura son derivadas: solo las escribe el servicio editorial, en la misma
  transacción que la transición, y las pruebas vigilan que coincidan.
- Publicar una estructura no publica sus relaciones: cada relación se revisa y publica
  aparte.
- Si cambia el nombre de un accidente en una revisión, las relaciones publicadas que lo
  citan muestran el nombre anterior hasta que se vuelvan a publicar.
