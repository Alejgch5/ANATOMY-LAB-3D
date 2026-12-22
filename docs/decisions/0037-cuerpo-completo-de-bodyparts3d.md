# 0037. Cuerpo humano completo de BodyParts3D: inventario, curación, modelo y relaciones

- Estado: Aceptada
- Fecha: 2026-12-15

## Problema

El responsable pidió el 15-12-2026 terminar toda la anatomía en la Fase 6, con FMA como fuente
de las relaciones (ADR 0036), antes de seguir con las funcionalidades. El esqueleto (ADR 0033)
cubre 242 de las 2234 mallas de la Release 4.0 de BodyParts3D: faltaban músculos, vasos,
sistema nervioso, vísceras, órganos de los sentidos y piel, con sus fichas y sus relaciones.

## Alternativas

1. **Un activo por sistema** y un visor que cargue varios a la vez: carga por capas, pero exige
   rehacer el cargador del visor (un manifiesto por escena) y el mapeo entre activos.
2. **Un activo único con todos los sistemas** y las capas del visor (ya existentes: visibilidad,
   opacidad y disección por capa) para mostrarlos u ocultarlos.
3. **Curar a mano** cada estructura en la administración: unas mil fichas sin trazabilidad.

## Decisión

Opción 2, con un inventario y una curación reproducibles:

- **Inventario** (`python manage.py curate_bodyparts3d_body`, módulo `apps/anatomy/bodyparts3d`):
  las listas oficiales de BodyParts3D dan el concepto de cada archivo (el más específico; único
  en las 2234 mallas, coincide con la cabecera OBJ y cubre los 17 archivos sin concepto en la
  cabecera). La **estructura genérica** sigue el ADR 0015: si el nombre lleva «left» o «right» y
  hay un padre IS-A con el mismo nombre sin el lado, ese padre es la estructura y el lado va al
  mapeo; si no, el lado es parte del nombre («Left colic artery» es una arteria distinta) y la
  estructura es el propio concepto. El esqueleto sale idéntico al ya importado (comprobado).
- **Grupo, tipo, capa y sistema:** el esqueleto, por las mismas raíces que el ADR 0033; el resto,
  por los antepasados IS-A en FMA 5.1.0 (y, para las zonas sin linaje en FMA, en el árbol de la
  propia BodyParts3D) con reglas ordenadas y una excepción explícita (dos zonas del trapecio que
  solo son «organ zone» en ambas fuentes). Una zona hereda el grupo del todo del que es parte.
  Ningún concepto queda sin clasificar: el comando se detiene si ocurre.
- **Exclusiones:** cinco archivos que duplican exactamente la geometría de otro del mismo
  concepto (FJ2772, FJ2013, FJ2386, FJ2394 y FJ2769). La tubería de activos detecta los
  duplicados y se detiene si alguno no está declarado.
- **Curación** (`body_structures.json`, PROPUESTA pendiente de revisión académica): nombre inglés
  de FMA 5.1.0; nombre español de `body_names_es.json` (preparado con ayuda de IA, preferido según
  la terminología internacional en español y tradicionales como sinónimos); tipo afinado por el
  nombre (cavidades, haces, núcleos, cartílagos, glándulas, membranas...); sistemas añadidos
  (músculos de la laringe también respiratorios, extraoculares también de los sentidos...);
  regiones de las categorías de FMA que nombran la región y, en los órganos, de su nombre; los
  vasos sin región explícita no la tienen; descripciones de plantilla (tipo, par o impar por los
  lados de sus mallas, región y sistema), sin afirmaciones que no estén en esos datos. Sin nombres
  latinos (licencia de TA pendiente, PRV-0003).
- **Modelo** (`pnpm --filter @anatomy-lab/asset-tools generate:body`): 2229 nodos con el
  identificador FJ, materiales por grupo, tres niveles con Draco (alto con las mallas completas;
  medio y bajo simplificados con meshoptimizer): 22,5 MiB, 12,3 MiB y 6,6 MiB.
- **Importación** (`import_bodyparts3d_body`): publica por el flujo de cuatro ojos las 897
  estructuras nuevas (reutiliza las 147 del esqueleto), registra el activo «Cuerpo humano
  (BodyParts3D 4.0)» y verifica el mapeo de los 2229 nodos con su lado; la procedencia es la de
  BodyParts3D (PRV-0002). Cada estructura cita BodyParts3D (concepto y malla) y FMA (nombre
  inglés y clasificación). Es idempotente.
- **Relaciones** (ADR 0036, ampliado): 909 relaciones de FMA 5.1.0 entre las estructuras, con el
  camino recorrido en cada cita. Los 77 nervios con nombre que la inervación necesita y que
  BodyParts3D no modela se publican como estructuras sin modelo 3D (nombres en español en
  `fma_structures_es.json`).
- **Fichas:** dos secciones nuevas para lo que FMA no precisa: «Uniones (origen o inserción sin
  precisar)» en los músculos y «Territorio de inervación (fibras sin precisar)» en los nervios.

## Justificación

Las capas del visor ya resuelven mostrar y ocultar sistemas, así que un activo único da el atlas
integrado (músculos sobre huesos, vasos, vísceras) sin rehacer el cargador. Todas las reglas son
código probado y revisable; lo que no sale de las fuentes está marcado como propuesta.

## Consecuencias

- **Cobertura de BodyParts3D 4.0, no de la anatomía entera:** faltan músculos (p. ej., el
  dorsal ancho, los abdominales anteriores o los masticadores), la mayoría de los nervios
  periféricos (solo hay nervios de la órbita) y estructuras de la mujer (el modelo es masculino).
  Muchos músculos vienen por cabezas o porciones (bíceps, tríceps, deltoides, trapecio), sin la
  pieza del músculo entero.
- **FMA es desigual** (ADR 0036): hay músculos sin origen, inserción o inervación declarados, y
  695 aserciones de inervación apuntan a ramas sin `branch_of` hasta un nervio con nombre: no se
  completan con suposiciones. FMA no describe acciones.
- **Rendimiento:** 2229 mallas y 1,07 M de triángulos en el nivel bajo; hay que medirlo en
  dispositivos reales y valorar la carga por capas (alternativa 1) si no alcanza los objetivos
  del ADR 0027.
- **Tamaño del repositorio:** los tres GLB suman unos 41 MiB; regenerarlos añade otro tanto al
  historial, así que solo se regeneran con una versión nueva del activo.
- La revisión académica de toda la curación y las relaciones queda pendiente (RA-22 y RA-23).
