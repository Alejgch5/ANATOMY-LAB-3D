# Datos de la anatomía real (BodyParts3D 4.0)

Los usan `python manage.py import_bodyparts3d_skeleton` (esqueleto, ADR 0033) e
`import_bodyparts3d_body` (cuerpo completo, ADR 0037). Material de terceros:
BodyParts3D, © The Database Center for Life Science licensed under CC Attribution 4.0
International. Procedencia: PRV-0002 en el
[registro de procedencia](../../../../../../docs/licensing/PROVENANCE_REGISTER.md).

| Archivo                     | Qué es                                                                                                                                                                                                                                                                                                       | Quién lo edita                                                                                                |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------- |
| `skeleton_model.json`       | Fuente (URL, versión, sumas SHA-256, licencia y atribución), archivos GLB por nivel de detalle y los 242 nodos con su concepto FMA y su lateralidad.                                                                                                                                                           | Nadie a mano: lo genera `pnpm --filter @anatomy-lab/asset-tools generate:skeleton` desde la Release 4.0.        |
| `skeleton_structures.json`  | Las 147 estructuras: nombres en español e inglés, sinónimos y abreviaturas, tipo, capa, forma del hueso, sistemas, regiones y descripción.                                                                                                                                                                       | El equipo editorial, con la revisión académica (ADR 0025 y 0032).                                             |

## Qué es verificable y qué es propuesta

- **De la fuente (BodyParts3D 4.0):** el nombre inglés preferido (el nombre FMA del concepto,
  con mayúscula inicial), el identificador FMA, la geometría, la lateralidad y la agrupación de
  mallas por concepto genérico. Cada estructura cita la base de datos y el artículo
  (Mitsuhashi et al., Nucleic Acids Res. 2008, PMID 18835852).
- **Propuesta del proyecto, preparada con ayuda de IA y pendiente de revisión académica:** los
  nombres en español (preferido según Terminologia Anatomica, con los tradicionales como
  sinónimos: fíbula/peroné, ulna/cúbito, patela/rótula, talus/astrágalo, escápula/omóplato), la
  forma del hueso, las regiones, los sistemas y las descripciones.
- **Deducido de la geometría:** el disco FJ3211 está asignado en la fuente al concepto genérico
  «intervertebral disk» (FMA10446); por su altura entre los discos de T11 y de L1 es el disco
  T12-L1. No lleva identificador FMA propio sino `OTHER: BodyParts3D FMA10446`.
- **Sin nombres latinos** hasta resolver la licencia de la terminología (ANATOMY_DATA_MODEL.md).

## Reglas de las descripciones

Plantillas con los datos anteriores, sin afirmaciones que no estén en ellos:

- Hueso: «Hueso {forma} {par|impar} {de la región principal}. Forma parte del esqueleto
  {axial|apendicular}.» Par o impar sale de la lateralidad de los nodos del modelo. Las
  vértebras empiezan por «Vértebra {cervical|torácica|lumbar} ({abreviatura})».
- Cartílago costal: «Cartílago costal par del tórax que prolonga por delante la {n.ª} costilla».
- Disco intervertebral: «Disco intervertebral de la columna {segmento}, situado entre {vértebra
  superior} y {vértebra inferior}», según la convención de FMA (el disco toma el nombre de la
  vértebra superior: «intervertebral disk of axis» es el disco C2-C3).

## Cuerpo completo (ADR 0037)

| Archivo                | Qué es                                                                                                                                       | Quién lo edita                                                                       |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| `body_nodes.json`      | Las 2229 mallas con su concepto, su estructura genérica, su lado y su grupo (5 duplicados exactos excluidos).                                | Nadie a mano: `curate_bodyparts3d_body` (con FMA 5.1.0).                             |
| `body_structures.json` | Las 897 estructuras que no son del esqueleto: tipo, capa, sistemas, regiones, nombres y descripción.                                          | Nadie a mano: `curate_bodyparts3d_body` a partir de las reglas y de los nombres.     |
| `body_names_es.json`   | Los nombres en español de esas 897 estructuras (y sinónimos), por concepto FMA, con la etiqueta de FMA como referencia.                       | El equipo editorial, con la revisión académica; después, regenerar la curación.     |
| `body_model.json`      | Archivos GLB del activo «Cuerpo humano» (tamaños y sumas) y los nodos.                                                                      | Nadie a mano: `pnpm --filter @anatomy-lab/asset-tools generate:body`.                |

Orden para regenerar: `curate_bodyparts3d_body --source <carpeta> --fma <fma.owl>`, después
`generate:body --source <carpeta>`, después `extract_fma_relations --source <fma.owl>`.

- **De las fuentes:** el concepto y la geometría de cada malla (BodyParts3D 4.0) y el nombre
  inglés (FMA 5.1.0).
- **Reglas del proyecto** (`apps/anatomy/bodyparts3d`): estructura genérica (lado en el mapeo
  salvo que forme parte del nombre), grupo por los antepasados IS-A en FMA, tipo y sistemas
  afinados por el nombre, regiones de las categorías de FMA o del nombre del órgano.
- **Propuesta con ayuda de IA, pendiente de revisión académica:** los nombres en español y las
  descripciones de plantilla («Músculo par del brazo. Forma parte del sistema muscular.»).

## Relaciones

Las relaciones (articulaciones, origen, inserción, inervación, irrigación, ramas, drenaje) no
están aquí: salen de FMA 5.1.0 (`../fma/fma_relations.json`, ADR 0036) y las publica
`import_fma_relations`.
