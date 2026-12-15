# Registro de revisión académica

> Proceso decidido por el responsable del proyecto el 9 de diciembre de 2026
> ([ADR 0025](../decisions/0025-proceso-de-revision-academica.md)). **Ningún contenido generado por
> IA, o con ayuda de IA, se considera validado sin la revisión del revisor académico.** Este
> registro es la lista comprobable de lo que falta por revisar.

## Revisor académico

| Campo                  | Valor                                                                                     |
| ---------------------- | ----------------------------------------------------------------------------------------- |
| Perfil requerido       | Médico anatomista o docente de Anatomía Humana                                            |
| Persona                | **Por identificar**                                                                       |
| Titulación y centro    | Por registrar                                                                             |
| Fecha de incorporación | Por registrar                                                                             |
| Alcance                | Contenido anatómico, orden de disección, actividades de aprendizaje y propuestas de abajo |

## Cómo se registra una revisión

1. El revisor revisa el elemento en su ubicación (documento, código o herramienta editorial).
2. Se añade una fila al **historial** de este documento con:
   - la fecha;
   - el revisor;
   - los elementos revisados;
   - la decisión (aprobado, aprobado con cambios o rechazado);
   - la referencia de los cambios (ADR, commit o versión editorial).
3. Se actualiza el estado del elemento en la tabla de pendientes, y los cambios se aplican en el
   ADR o el código correspondientes, con referencia a la revisión.
4. El contenido anatómico real publicado se revisa en la administración con el rol de revisor
   académico (desde la Fase 6, [ADR 0032](../decisions/0032-revision-academica-progresiva.md)):
   en la ficha de cada estructura, relación o actividad, «Revisión académica» registra la
   decisión (aprobar, devolver para corrección u observación), los aspectos, las observaciones
   y las correcciones propuestas. El historial queda en el sistema y la web muestra el estado.
   La revisión no bloquea la publicación: cada versión nueva vuelve a quedar pendiente.

## Pendientes de revisión

Todos estos elementos son **propuestas generadas con ayuda de IA**. Los datos de desarrollo,
marcados como FICTICIOS, no se revisan porque no son contenido.

| ID    | Elemento                                                                                                                                                                                                                                                                                   | Dónde                                                                                                                               | Estado     |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| RA-01 | Orden de disección por defecto                                                                                                                                                                                                                                                             | ADR 0019; `DEFAULT_DISSECTION_ORDER` en `packages/viewer-core/src/layers.ts`                                                        | Pendiente  |
| RA-02 | Reglas de dominio de las relaciones (tipos admitidos, calificadores, simetría, familias)                                                                                                                                                                                                   | ADR 0014; `apps/backend/apps/anatomy/rules.py`                                                                                      | Pendiente  |
| RA-03 | Interpretación de `SUPPLIES`, de los calificadores y de `ANASTOMOSES_WITH`                                                                                                                                                                                                                 | [ANATOMY_DATA_MODEL](../ANATOMY_DATA_MODEL.md#cuestiones-abiertas-revisor-anatómico)                                                | Pendiente  |
| RA-04 | Capa por defecto de cada tipo de estructura                                                                                                                                                                                                                                                | `DEFAULT_LAYER_BY_TYPE` en `rules.py`                                                                                               | Pendiente  |
| RA-05 | Jerarquía provisional de regiones                                                                                                                                                                                                                                                          | `REGIONS` en `apps/backend/apps/anatomy/migrations/0002_seed_catalogs.py`                                                           | Pendiente  |
| RA-06 | Catálogos de sistemas, disciplinas y tipos de relación (nombres y etiquetas)                                                                                                                                                                                                               | `SYSTEMS`, `DISCIPLINES` y `RELATIONSHIP_TYPES` en la misma migración                                                               | Pendiente  |
| RA-07 | Significado de «nivel de precisión»                                                                                                                                                                                                                                                        | `PrecisionLevel` en `apps/backend/apps/anatomy/choices.py`                                                                          | Pendiente  |
| RA-08 | Correspondencia entre relaciones y secciones de la ficha por tipo, y las secciones añadidas                                                                                                                                                                                                | ADR 0022; `apps/web/src/features/atlas/card/sections.ts`                                                                            | Pendiente  |
| RA-09 | Terminología de la interfaz: tipos, capas, tipos de accidente, subtipos de articulación, fibras, calificadores                                                                                                                                                                             | `apps/web/src/i18n/messages/atlas.es.ts` y `viewer.es.ts`                                                                           | Pendiente  |
| RA-10 | Mapeo de nodos de los modelos 3D reales (242 nodos del esqueleto, por el concepto FMA de la fuente)                                                                                                                                                                                        | Administración: activo «Esqueleto humano (BodyParts3D 4.0)»                                                                         | Pendiente  |
| RA-11 | Todo el contenido anatómico real: las 147 estructuras del esqueleto publicadas en la Fase 6                                                                                                                                                                                                | Administración: «Revisión académica» de cada estructura (estado pendiente)                                                          | Pendiente  |
| RA-12 | Estructura didáctica de las actividades: tipos (lección, recorrido, disección), niveles, objetivos, estructuras clave y pasos                                                                                                                                                              | ADR 0029; `apps/backend/apps/learning/models.py`                                                                                    | Pendiente  |
| RA-13 | Significado de «vista» y «estudiada» en el progreso y criterios de las recomendaciones                                                                                                                                                                                                     | ADR 0031; `apps/backend/apps/progress/services.py`                                                                                  | Pendiente  |
| RA-14 | Escenas de los pasos: qué se muestra, se oculta o se retira y acumulación de lo retirado en las disecciones                                                                                                                                                                                | ADR 0030; `apps/backend/apps/learning/snapshots.py`                                                                                 | Pendiente  |
| RA-15 | Terminología de la interfaz de aprendizaje y biblioteca (tipos de actividad, niveles, tipos de término del glosario)                                                                                                                                                                       | `apps/web/src/i18n/messages/learning.es.ts`                                                                                         | Pendiente  |
| RA-16 | Actividades, imágenes y órdenes de disección reales                                                                                                                                                                                                                                        | Herramienta editorial (solo hay actividades ficticias)                                                                              | Sin objeto |
| RA-17 | Curación del esqueleto: nombres en español (preferido según TA y sinónimos tradicionales), forma del hueso, regiones y sistemas                                                                                                                                                            | ADR 0033; `apps/backend/apps/anatomy/data/bodyparts3d/skeleton_structures.json`                                                     | Pendiente  |
| RA-18 | Descripciones de plantilla del esqueleto (par o impar, región, esqueleto axial o apendicular)                                                                                                                                                                                              | Mismo archivo; reglas en su `README.md`                                                                                             | Pendiente  |
| RA-19 | Disco T12-L1 identificado por la geometría (la fuente lo asigna al concepto genérico FMA10446)                                                                                                                                                                                             | ADR 0033                                                                                                                            | Pendiente  |
| RA-20 | Aspectos de la revisión académica (los nueve de la decisión más correlación clínica, adecuación didáctica, modelo 3D y otros)                                                                                                                                                              | ADR 0032; `apps/backend/apps/review/choices.py`                                                                                     | Pendiente  |
| RA-21 | Las 172 articulaciones del esqueleto importadas de FMA 5.1.0 y su correspondencia con las estructuras genéricas (y las 4 excluidas por reflexivas)                                                                                                                                         | ADR 0036; `apps/backend/apps/anatomy/data/fma/fma_relations.json`; administración: «Revisión académica» de cada relación            | Pendiente  |
| RA-22 | Curación del cuerpo completo: 897 estructuras (nombres en español, tipo, capa, sistemas, regiones y descripciones de plantilla) y los 77 nervios sin modelo 3D                                                                                                                             | ADR 0037; `apps/backend/apps/anatomy/data/bodyparts3d/body_names_es.json`, `body_structures.json` y `../fma/fma_structures_es.json` | Pendiente  |
| RA-23 | Las 1263 relaciones de FMA 5.1.0 de todo el cuerpo, también entre las estructuras de Z-Anatomy (origen, inserción, uniones, inervación, irrigación, ramas, drenaje, continuidad), y las reglas de correspondencia (partes, ramas, nervio con nombre)                                       | ADR 0036, 0037 y 0038; `apps/backend/apps/anatomy/data/fma/fma_relations.json`                                                      | Pendiente  |
| RA-24 | Cuerpo de Z-Anatomy: correspondencia de cada objeto con FMA o la TA2 (y las equivalencias explícitas), lado, grupos, tipos, regiones de los nervios, los 25 nombres en español propuestos, los de la TA2 de Z-Anatomy y lo excluido (sistema nervioso central, componentes no comerciales) | ADR 0038; `apps/backend/apps/anatomy/data/z_anatomy/`                                                                               | Pendiente  |

## Historial

| Fecha | Revisor | Elementos | Decisión | Referencia |
| ----- | ------- | --------- | -------- | ---------- |
| —     | —       | —         | —        | —          |
