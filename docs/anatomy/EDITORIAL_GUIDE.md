# Guía editorial

Guía práctica para crear, revisar y publicar contenido anatómico con la herramienta
editorial de la Fase 2 (administración de Django, ADR 0011). El porqué del modelo está en
[ANATOMY_DATA_MODEL](../ANATOMY_DATA_MODEL.md).

> **Reglas de oro.** No se inventan datos ni nombres. Cada afirmación lleva una fuente
> verificable. Nada se publica sin la revisión de otra persona. La IA nunca es una fuente.
> No se copian textos ni figuras de obras protegidas: se redacta y se cita.

## 1. Acceso

- Dirección: `/admin/` del backend (en local, <http://localhost:8000/admin/>).
- Entran las cuentas con el rol **ANATOMY_EDITOR** o **SYSTEM_ADMIN**, que solo puede
  conceder un administrador del sistema (en _Cuentas → Usuarios_). No hace falta la marca
  «es staff».
- Los editores ven el contenido, las fuentes y los activos. Las cuentas y la auditoría solo
  las ven los administradores del sistema.

## 2. Antes de escribir: fuentes y procedencia

1. **Fuentes bibliográficas** (_Referencias → Fuentes bibliográficas_): crea cada libro,
   artículo o estándar con al menos un identificador (DOI, PMID, ISBN o URL). Sin él, la
   fuente no es verificable y no permite publicar.
2. **Material de terceros** (modelos, imágenes, textos, terminología): registra antes su
   procedencia (_Activos 3D y procedencia → Registro de procedencia_) con los 10 pasos de
   la sección 14. Solo un administrador del sistema puede aprobarla, y solo con todos los
   pasos completos.

## 3. Crear una estructura

1. _Anatomía → Estructuras anatómicas → Añadir_. Elige el **tipo**; la **capa 3D** se
   propone sola. Indica el **nivel de precisión** y escribe la **descripción en español**
   (la inglesa es opcional).
2. En la misma página:
   - **Nombres:** el preferido en español y en inglés (obligatorios), más sinónimos,
     epónimos, abreviaturas y términos en desuso, con su fuente terminológica. El latín se
     añadirá cuando se confirme la licencia de la terminología.
   - **Sistemas y regiones:** al menos un sistema; marca como máximo uno principal de cada.
   - **Jerarquía:** las estructuras de las que esta forma parte (`PART_OF`) o de las que es
     un tipo (`IS_A`). Se rechazan los ciclos.
   - **Identificadores externos:** códigos TA2 o FMA, si se conocen.
3. Pulsa **Grabar y continuar editando**. Aparecen entonces:
   - el **detalle del tipo** (acción del músculo, trayecto del nervio, clase de la
     articulación...);
   - los **accidentes** (nombre en español e inglés);
   - las **variantes**;
   - las **citas**: al menos una. Una cita puede concretar el accidente o la variante que
     respalda y el dato concreto («acción», «trayecto») con su página o figura.

El código (`AL-000001`) se asigna solo y no cambia nunca.

## 4. Crear una relación

_Anatomía → Relaciones anatómicas → Añadir_:

- **Origen, tipo y destino.** Cada relación se guarda en un solo sentido: por ejemplo,
  «nervio → `INNERVATES` → músculo». La ficha del músculo mostrará «inervado por».
- **Calificador** cuando lo admite el tipo: fibras motoras o sensitivas en `INNERVATES`,
  drenaje venoso o linfático en `DRAINS_TO`.
- **Precisión:** el accidente de cada extremo (p. ej., dónde se inserta), una región y una
  nota de contexto («a nivel de...»).
- **Citas:** al menos una.
- Las relaciones simétricas (`ARTICULATES_WITH`, `ADJACENT_TO`, `ANASTOMOSES_WITH`) se
  guardan una sola vez, en el orden que decide el sistema.

Una relación solo es visible para los estudiantes cuando ella y sus dos estructuras están
publicadas.

## 5. Revisar y publicar

| Paso              | Quién            | Botón                                         |
| ----------------- | ---------------- | --------------------------------------------- |
| Enviar a revisión | Autor            | **Enviar a revisión** (valida los requisitos) |
| Pedir cambios     | Otra persona     | **Solicitar cambios** (nota obligatoria)      |
| Retirar el envío  | Autor            | **Volver a borrador**                         |
| Verificar         | Otra persona     | **Verificar**                                 |
| Publicar          | Cualquier editor | **Publicar** (crea la versión e instantánea)  |

Los botones aparecen arriba a la derecha de cada ficha, solo cuando la acción es posible
para ti. Si falta algo, el sistema lo explica y no cambia el estado. Mientras la unidad no
está en borrador, sus campos se muestran en modo lectura.

**Revisión académica (ADR 0025 y 0032):** el contenido real se publica por el flujo de cuatro
ojos y queda **pendiente de revisión académica**, que se muestra en la web. La persona con el
rol de revisor académico (y su titulación registrada en «Perfiles de revisor académico») abre
la ficha publicada en la administración, pulsa **Revisión académica** y registra la decisión:

- **Aprobar** la versión publicada;
- **Devolver para corrección**, con los aspectos y las observaciones (y, si procede, las
  correcciones exactas que propone): los editores las aplican en una versión nueva, que vuelve
  a quedar pendiente;
- **Observación** sin decisión, que no cambia el estado.

Quien envió o verificó una versión no puede hacer su revisión académica. El historial de cada
unidad está en la misma página y en «Revisiones académicas».

## 6. Corregir lo publicado

Pulsa **Iniciar una revisión**: la copia de trabajo vuelve a borrador y los estudiantes
siguen viendo la versión publicada. Corrige, envía, verifica y publica de nuevo: se crea la
versión siguiente. El historial completo está en _Versiones del contenido_.

## 7. Retirar y borrar

- **Retirar** (nota obligatoria) deja de mostrar la unidad a los estudiantes y conserva su
  historial. **Reactivar** la devuelve a borrador.
- Solo se **borran** los borradores que nunca se publicaron.

## 8. Activos 3D

1. Con la procedencia aprobada, crea el activo (_Activos 3D_) y sus archivos: nivel de
   detalle, formato y clave en el almacenamiento.
2. **Aprobar el activo** exige que su procedencia esté aprobada y permita el uso comercial y
   la redistribución, y que tenga al menos un archivo. Para aprobar la procedencia hay que
   registrar, entre otros datos, las modificaciones (o que no las hay) y los permisos de
   redistribución (ADR 0026).
3. En _Correspondencias de nodos_, asigna cada nodo del modelo a su estructura y su lado
   (izquierdo, derecho, línea media). Revisa y usa la acción **Verificar las
   correspondencias seleccionadas**. Si cambias el nodo, la estructura o el lado, la
   verificación se pierde.
4. El visor solo usará nodos verificados de estructuras publicadas.

### Importar el esqueleto real

El esqueleto de BodyParts3D 4.0 no se carga a mano: `python manage.py
import_bodyparts3d_skeleton --editor <correo> --verifier <correo> [--approver <correo>]`
publica sus 147 estructuras por el flujo de cuatro ojos, registra el activo con sus tres
niveles de detalle y verifica el mapeo de sus 242 nodos. La curación (nombres en español,
forma, regiones y descripciones) está en
`apps/backend/apps/anatomy/data/bodyparts3d/skeleton_structures.json` y se revisa como una
propuesta (ADR 0033). Es idempotente: no toca lo que ya existe, así que las correcciones
posteriores se hacen en la administración, con una versión nueva.

### Importar el cuerpo completo

`python manage.py import_bodyparts3d_body --editor <correo> --verifier <correo> [--approver
<correo>]` publica las 897 estructuras de los demás sistemas (reutiliza las del esqueleto),
registra el activo «Cuerpo humano (BodyParts3D 4.0)» y verifica el mapeo de sus 2229 nodos. Los
nombres en español se corrigen en `apps/backend/apps/anatomy/data/bodyparts3d/body_names_es.json`
y se regenera la curación con `curate_bodyparts3d_body` (ADR 0037); lo ya publicado se corrige en
la administración, con una versión nueva.

### Importar el cuerpo de Z-Anatomy

`python manage.py import_z_anatomy --editor <correo> --verifier <correo> [--approver <correo>]`
publica las 997 estructuras que BodyParts3D 4.0 no tiene (nervios periféricos y sus ramos,
plexos, músculos, vasos, ligamentos, nódulos linfáticos...), registra el activo «Cuerpo humano
(Z-Anatomy)» (CC BY-SA 4.0, uso académico; ADR 0038) y verifica el mapeo de sus 2583 nodos,
también hacia las estructuras de BodyParts3D, que deben existir antes. La procedencia PRV-0001
la aprueba un administrador del sistema. Los nombres en español vienen de la TA2 de Z-Anatomy;
los que no trae se corrigen en `apps/backend/apps/anatomy/data/z_anatomy/z_anatomy_names_es.json`
y se regenera la curación con `curate_z_anatomy`. Si un nervio de FMA ya estaba publicado sin
modelo 3D, la importación lo revisa: su descripción y sus regiones pasan a ser las de la curación.

### Importar el cuerpo femenino del Human Reference Atlas

`python manage.py import_hra --editor <correo> --verifier <correo> [--approver <correo>]`
publica las 315 estructuras que el proyecto no tenía (útero y sus partes, ovarios, tubas
uterinas, vagina, ligamentos del útero y del ovario, mama, vasos uterinos, regiones del encéfalo,
segmentos de la médula espinal...), registra el activo «Cuerpo femenino (Human Reference Atlas)»
(CC BY 4.0; ADR 0039) y verifica el mapeo de sus 832 nodos, también hacia las 208 estructuras de
BodyParts3D y Z-Anatomy, que deben existir antes. Su ficha de procedencia la aprueba un
administrador del sistema. Los nombres en español vienen de la TA2 de Z-Anatomy; los que no trae
se corrigen en `apps/backend/apps/anatomy/data/hra/hra_names_es.json` y se regenera la curación con
`curate_hra`. Las 95 mallas sin identidad (contexto) se ven en el visor, pero no se pueden
seleccionar: para identificarlas hace falta una fuente (por ejemplo, la ontología del atlas de
Allen), no una suposición.

### Importar las relaciones de FMA

Las relaciones reales salen de FMA 5.1.0 (ADR 0036). `python manage.py import_fma_relations
--editor <correo> --verifier <correo> [--approver <correo>]` publica, por el mismo flujo, las
relaciones de `apps/backend/apps/anatomy/data/fma/fma_relations.json` entre estructuras que ya
existen (1366 en todo el cuerpo, con las estructuras de Z-Anatomy y del Human Reference Atlas). Cada relación cita la base de datos FMA,
con las aserciones que la respaldan en la nota de la cita, y el artículo de referencia. Para
revisar una relación, compara esas aserciones con la ficha: si FMA no la respalda o la
correspondencia con la estructura genérica es incorrecta, devuélvela con una observación. El
archivo no se edita a mano: se regenera con `extract_fma_relations` desde el OWL oficial.

## 9. Imágenes

Las imágenes de las lecciones y de la biblioteca son activos de tipo _Imagen_ (PNG, JPEG o
WebP) con la misma procedencia que los modelos 3D. Para aprobar una imagen hace falta, además,
el **texto alternativo en español**: describe lo que muestra la imagen para quien no la ve
(«Esquema de un brazo con…»), no repite el pie. El pie y la versión en inglés son opcionales.
Una imagen nunca aparece en el visor 3D.

## 10. Actividades de aprendizaje

En _Lecciones_, _Recorridos guiados_ y _Disecciones guiadas_
([ADR 0029](../decisions/0029-contenido-de-aprendizaje-y-su-publicacion.md)):

1. **Datos comunes:** título, slug (la dirección de la actividad: no lo cambies después de
   publicar), resumen, nivel, minutos estimados, región y modelo 3D; las estructuras clave (las
   que la actividad enseña: al completarla pasan a «estudiadas» en el progreso del estudiante)
   y las citas con su localizador (página, capítulo...).
2. **Pasos**, en orden:
   - **lección:** objetivos (uno por línea) y secciones con texto, imagen opcional y escena;
   - **recorrido:** paradas sobre una estructura, con texto y escena (la estructura de la
     parada se selecciona y se encuadra sola);
   - **disección:** pasos con instrucciones, las estructuras que se retiran (se acumulan de un
     paso al siguiente) y las que hay que identificar.
3. **Escena** de cada paso: qué muestra el visor, en JSON. Todas las claves son opcionales
   ([ADR 0030](../decisions/0030-escenas-de-los-pasos-y-guia-en-el-visor.md)):

   ```json
   {
     "view": "ANTERIOR",
     "focus": ["<id>"],
     "select": ["<id>"],
     "hide": ["<id>"],
     "labels": "selection"
   }
   ```

   Los identificadores son los UUID de las estructuras (aparecen en la dirección de su
   ficha, en la administración o en el atlas: `/atlas/structures/<id>`) y tienen que estar en
   el modelo 3D de la actividad.

4. **Textos sin formato:** un párrafo por bloque, separados por una línea en blanco. No se
   admite HTML ni Markdown.
5. **Revisar y publicar** como el resto del contenido (sección 5). Al enviarla a revisión se
   comprueba que esté completa: estructuras publicadas y en el modelo, imágenes y modelo
   aprobados, escenas válidas y nada ficticio en una actividad real. **El orden de una
   disección y la corrección didáctica los decide la revisión humana**
   ([ADR 0025](../decisions/0025-proceso-de-revision-academica.md)); la validación no los
   sustituye.

### Casos clínicos

En _Casos clínicos_ ([ADR 0040](../decisions/0040-laboratorio-de-evaluacion.md)), con los datos
comunes de las actividades (el modelo 3D no hace falta):

1. **Presentación clínica:** el caso tal como lo lee el estudiante (anamnesis, exploración,
   hallazgos), en párrafos separados por una línea en blanco.
2. **Preguntas**, en orden: el enunciado, de **tres a cinco opciones** escritas desde la A sin
   saltos, la **opción correcta**, la **explicación** que verá el estudiante al contestar y, si
   se quiere, la **estructura** de la que trata (enlaza su ficha y cuenta para su dominio).
3. **Revisar y publicar** como el resto (sección 5): al enviarlo se comprueba la presentación,
   que cada pregunta tenga enunciado, explicación, al menos tres opciones y la correcta con texto,
   y que las estructuras estén publicadas. Las respuestas y las explicaciones son contenido
   clínico: las valida el revisor académico (RA-28). La API pública no las muestra; se revelan
   al resolver el caso en el laboratorio de evaluación.

## 11. Evaluaciones

En _Evaluaciones_ se configuran las evaluaciones del laboratorio
([ADR 0040](../decisions/0040-laboratorio-de-evaluacion.md)). No contienen afirmaciones
anatómicas (las preguntas se generan desde el contenido publicado al empezar cada intento), así
que se publican con la casilla _Publicada_, sin el flujo de cuatro ojos:

1. **Título y descripción** en español (y en inglés si se quiere) y el identificador (la
   dirección; `attempts` y `statistics` están reservados).
2. **Preguntas:** los tipos (sistema, región, relaciones, identificación 3D y spotter), los
   sistemas y las regiones que cubren (vacío: todos; cada región incluye sus subregiones) y el
   **modelo 3D aprobado**, obligatorio para la identificación 3D y el spotter. Contenido real y
   ficticio no se mezclan: el modelo tiene que coincidir con la casilla _Datos ficticios_.
3. **Condiciones:** modo (práctica, con la corrección tras cada respuesta, o examen, con la
   corrección al terminar), número de preguntas (hasta 100), tiempo límite, segundos por
   estación del spotter y porcentaje para aprobar (vacío: sin umbral).

Si el alcance no da para todas las preguntas pedidas, el intento se crea con las que haya; si no
da para ninguna, el estudiante ve el aviso. Los intentos y las respuestas son datos personales
del estudiante y no aparecen en la administración.

## 12. Reportes de errores

Los usuarios reportan errores del contenido publicado. En _Reportes de contenido_ cambia el
estado (en revisión, resuelto, rechazado) y escribe la resolución; se registra quién lo
resolvió. Para corregir el contenido, sigue la sección 6.

## 13. Entorno de desarrollo

`docker compose exec backend python manage.py seed_fictitious_content` crea:

- tres cuentas de prueba (dos editores y un administrador del sistema), cuyas contraseñas
  muestra en pantalla;
- una red de contenido **ficticio** publicada: 12 estructuras, 20 relaciones, el modelo 3D,
  una imagen, dos lecciones, un recorrido y una disección guiada (que **no es un protocolo de
  disección**).

Con `--reset` la vuelve a crear. En producción no funciona.
