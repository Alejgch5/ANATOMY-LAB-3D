# 0036. FMA 5.1.0 como fuente verificable de las relaciones anatómicas

- Estado: Aceptada
- Fecha: 2026-12-15

## Problema

Toda relación anatómica real (articulaciones, origen e inserción, inervación, irrigación,
ramas) exige una fuente verificable. La fuente prevista, OpenStax Anatomy and Physiology 2e,
resultó incompatible (CC BY-NC-SA 4.0 y prohibición de ingerirla en modelos de lenguaje), así
que las articulaciones del esqueleto quedaron pendientes (ADR 0033). El responsable decidió el
15-12-2026: «Usa FMA como fuente de las relaciones», con el objetivo de completar la anatomía en
la Fase 6.

## Alternativas

1. **Redactar las relaciones con ayuda de IA y dejarlas a la revisión académica:** no hay fuente
   que las respalde; contradice la regla de no sustituir lo desconocido por suposiciones.
2. **Un libro de texto con licencia abierta:** los candidatos revisados no permiten el uso
   comercial o el trabajo asistido por IA (OpenStax, PRV-0004).
3. **Foundational Model of Anatomy (FMA):** ontología de referencia de anatomía humana de la
   Universidad de Washington, con identificadores que ya usa BodyParts3D (sus mallas llevan el
   concepto FMA) y con relaciones explícitas entre clases.

## Decisión

Opción 3, con estas reglas:

- **Versión y licencia verificadas en el servidor oficial** el 15-12-2026
  (`http://sig.biostr.washington.edu/share/downloads/fma/release/latest/`): FMA 5.1.0
  (`Version.txt`, `owl:versionInfo`), `fma.owl` de 208 047 132 bytes (SHA-256 `beb3dc47…94c3`),
  `LICENSE` con el texto íntegro de **CC BY 4.0** (SHA-256 `7e7170e3…2661`) y
  `archive_metadata.json` (repositorio uw-sig/FMA, etiqueta 5.1.0, commit `c6f70808`). El
  servidor solo sirve HTTP: la descarga se hizo a través del proxy del entorno. Ficha de
  procedencia: PRV-0005 (migración `assets` 0007), aprobada por un administrador del sistema
  antes de importar.
- **El OWL no se versiona** (208 MB). `python manage.py extract_fma_relations --source
fma.owl` lo lee en flujo, solo después de comprobar su suma, y guarda en
  `apps/anatomy/data/fma/fma_relations.json` las relaciones entre las estructuras curadas, cada
  una con **todas las aserciones de FMA que la respaldan** (sujeto, propiedad y objeto con sus
  etiquetas). Ese archivo es lo que se revisa y se importa.
- **Correspondencia con el modelo del proyecto** (`apps/anatomy/fma/mapping.py`), sin
  inferencias que FMA no contenga:
  1. Una clase de FMA corresponde a una estructura si es su concepto o desciende de él por IS-A,
     tomando el antepasado más cercano: «Right humerus» es un «Humerus». Las estructuras son
     genéricas y el lado está en el mapeo de los nodos (ADR 0015).
  2. Las relaciones simétricas se guardan una vez (orden canónico, ADR 0014).
  3. Las que quedarían reflexivas al quitar el lado (el parietal izquierdo con el derecho) se
     excluyen y se listan aparte: una estructura no puede relacionarse consigo misma.
- **Tipos de relación.** Por ahora se extrae `articulates_with` → `ARTICULATES_WITH`. Las demás
  propiedades de FMA se incorporarán con su sistema y con la misma trazabilidad; la
  correspondencia prevista (a confirmar con los datos de cada sistema) es: `has_origin` →
  `ORIGINATES_FROM`, `has_insertion` → `INSERTS_INTO`, `attaches_to` → `ATTACHED_TO`,
  `nerve_supply` → `INNERVATES` (del nervio a la estructura, sin calificador porque FMA no
  distingue fibras), `arterial_supply` → `SUPPLIES`, `venous_drainage` y `tributary_of` →
  `DRAINS_TO` (venoso), `branch_of` → `BRANCH_OF` y `continuous_distally_with` →
  `CONTINUES_AS`. `attaches_to` no se convierte en origen o inserción: FMA no lo distingue.
- **Importación** (`import_fma_relations`): por el flujo de cuatro ojos (`--editor` envía;
  `--verifier` verifica y publica), solo entre estructuras que ya existen, con dos citas por
  relación (la base de datos FMA, con las aserciones en la nota, y el artículo de referencia,
  Rosse y Mejino, J Biomed Inform 2003, DOI 10.1016/j.jbi.2003.11.007). Es idempotente. La
  revisión académica queda pendiente y no bloquea la integración (ADR 0032).
- **Atribución** (CC BY 4.0): «Foundational Model of Anatomy (FMA) 5.1.0, Structural
  Informatics Group, University of Washington (creador: Cornelius Rosse; autor principal y
  curador: Jose Leonardo V. Mejino Jr.), con licencia CC BY 4.0», indicando que las relaciones
  se extrajeron y adaptaron.

## Justificación

FMA es la fuente explícita, con licencia compatible con el uso comercial y sin restricciones
sobre el trabajo asistido por IA, y comparte los identificadores de BodyParts3D: la
correspondencia entre la geometría y las relaciones no depende de nombres. Guardar las
aserciones originales permite que la revisión académica compruebe cada relación sin abrir el
OWL.

## Consecuencias

- **172 articulaciones** entre las 146 estructuras del esqueleto con concepto FMA, publicadas
  con su revisión académica pendiente; quedan 4 excluidas por reflexivas (suturas entre los
  huesos izquierdo y derecho: parietal, nasal, maxilar y palatino).
- **FMA es incompleta y desigual**, y no se completa con suposiciones: por ejemplo, la 5.1.0 no
  declara el origen, la inserción ni la inervación del bíceps braquial, y muchas inervaciones
  apuntan a ramas concretas («Rectus femoris branch of femoral nerve») y no al nervio. Lo que
  FMA no declare se anotará como pendiente.
- **FMA no describe funciones** (acciones musculares): necesitarán otra fuente verificable o
  quedarán pendientes.
- Las equivalencias latinas de Terminologia Anatomica que contiene FMA no se usan (licencia de
  TA pendiente, PRV-0003), ni sus equivalencias en español, de calidad desigual (p. ej.,
  «Tejido fino del músculo cardiaco»).
- Si se cambia de versión de FMA hay que regenerar el archivo, revisar las diferencias y crear
  una ficha de procedencia nueva.
