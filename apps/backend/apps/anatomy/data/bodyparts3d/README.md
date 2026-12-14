# Datos del esqueleto real (BodyParts3D 4.0)

Los usa `python manage.py import_bodyparts3d_skeleton` (ADR 0033). Material de terceros:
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

## Qué no incluye todavía

Las **articulaciones** (`ARTICULATES_WITH`): toda relación real exige una fuente verificable. La
prevista, OpenStax Anatomy and Physiology 2e, tiene hoy licencia CC BY-NC-SA 4.0 y prohíbe
ingerirla en modelos de lenguaje sin permiso, así que no se ha usado. La fuente queda pendiente
de decisión del responsable del proyecto.
