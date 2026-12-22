# 0033. Esqueleto real de BodyParts3D: modelo, importación y límites

- Estado: Aceptada (articulaciones de FMA 5.1.0 desde el 15-12-2026, ADR 0036)
- Fecha: 2026-12-14

## Problema

El responsable priorizó el 13-12-2026 la anatomía humana real, empezando por el esqueleto, y
autorizó usar BodyParts3D (CC BY 4.0) registrando antes la fuente, la versión, la autoría, la
licencia, la atribución, las modificaciones y el permiso de redistribución. Hay que convertir
los datos en un modelo navegable, publicar sus estructuras con fichas y hacerlo sin inventar
información.

## Alternativas

1. **Curación manual en la administración** de cada hueso: lenta y sin trazabilidad respecto a
   la fuente.
2. **Importación reproducible** desde los datos de la fuente más una curación versionada en el
   repositorio, publicada por el flujo editorial normal.
3. **Cargar el contenido sin el flujo editorial:** rompe el principio de cuatro ojos.

## Decisión

Opción 2:

- **Modelo** (tools/asset-pipeline, `generate:skeleton`): 242 mallas de la Release 4.0 (huesos,
  cartílagos costales y discos intervertebrales), un nodo por archivo FJ, ejes y unidades del
  proyecto, tres niveles de detalle con Draco y salida determinista. Se excluye FJ2772,
  duplicado exacto de FJ3201.
- **Estructuras genéricas** con la lateralidad en el mapeo de nodos (ADR 0015): 147 estructuras
  (117 huesos, 7 cartílagos costales y 23 discos). El esternón agrupa sus tres mallas. El
  visor, al pulsar un hueso par, indica qué lado se pulsó.
- **De la fuente:** el nombre inglés (nombre FMA), el identificador FMA, la geometría y la
  lateralidad. Cada estructura cita la base de datos BodyParts3D y a Mitsuhashi et al. (PMID
  18835852).
- **Propuesta del proyecto, con ayuda de IA y pendiente de revisión académica**
  (`skeleton_structures.json`): nombres en español (preferido según Terminologia Anatomica y
  los tradicionales como sinónimos), forma del hueso, regiones, sistemas y descripciones con
  plantillas que solo usan esos datos. Sin nombres latinos hasta resolver su licencia.
- **Deducido de la geometría:** el disco FJ3211, asignado en la fuente al concepto genérico
  «intervertebral disk» (FMA10446), es el T12-L1 por su altura; se identifica por el concepto de
  BodyParts3D y no por un FMA propio.
- **Importación** (`import_bodyparts3d_skeleton`): publica por el flujo de cuatro ojos
  (`--editor` envía; `--verifier` verifica, publica, aprueba el activo y verifica el mapeo), la
  procedencia PRV-0002 la aprueba un administrador del sistema (`--approver` o la
  administración) y comprueba que su suma SHA-256 es la de la Release usada. Es idempotente. La
  revisión académica queda pendiente (ADR 0032).
- **Procedencia** verificada de primera mano el 13-12-2026 (migración `assets` 0006).

## Justificación

Todo lo publicado se puede rastrear hasta la fuente o está marcado como propuesta. La
importación repite el mismo resultado en cualquier entorno y no crea un camino de publicación
paralelo.

## Consecuencias

- **Sin articulaciones todavía.** Toda relación real exige una fuente verificable. La prevista,
  OpenStax Anatomy and Physiology 2e, tiene hoy licencia CC BY-NC-SA 4.0 (no CC BY 4.0, como se
  anotó en el registro preliminar) y prohíbe ingerirla en modelos de lenguaje sin permiso
  escrito (comprobado el 14-12-2026 en sus avisos de licencia). No se usó y se borraron las
  copias descargadas. La fuente queda pendiente de decisión del responsable.
  **Actualización (15-12-2026):** el responsable eligió FMA; las articulaciones salen de FMA
  5.1.0 (ADR 0036).
- Los datos «parte de» de BodyParts3D 4.0 son regionales y tienen incoherencias (el temporal
  figura en el viscerocráneo; la falange proximal del anular izquierdo, en el meñique): solo se
  usaron para contrastar las regiones.
- Las E2E del esqueleto calculan sus puntos de clic con la geometría HIGH: si se regenera el
  modelo, hay que recalcularlos.
