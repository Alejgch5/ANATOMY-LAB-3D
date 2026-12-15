# Relaciones de FMA 5.1.0

Las genera `python manage.py extract_fma_relations --source fma.owl` y las usa
`python manage.py import_fma_relations` (ADR 0036). Material de terceros: Foundational Model of
Anatomy (FMA) 5.1.0, Structural Informatics Group, University of Washington (creador: Cornelius
Rosse; autor principal y curador: Jose Leonardo V. Mejino Jr.), con licencia
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Procedencia: PRV-0005 en el
[registro de procedencia](../../../../../../docs/licensing/PROVENANCE_REGISTER.md).

| Archivo              | Qué es                                                                                                                                                                                                      | Quién lo edita                                                     |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| `fma_relations.json` | La versión de FMA usada (archivo, SHA-256, licencia y atribución), las relaciones entre las estructuras curadas con las aserciones de FMA que respaldan cada una y el camino recorrido, los nervios con nombre que se incorporan y las relaciones excluidas con su motivo. | Nadie a mano: se regenera con `extract_fma_relations` desde FMA. |
| `fma_structures_es.json` | Los nombres en español de los nervios con nombre que se incorporan sin modelo 3D. | El equipo editorial, con la revisión académica. |

## Cómo se regenera

1. Descargar `fma.owl` del directorio oficial de la versión
   (`http://sig.biostr.washington.edu/share/downloads/fma/release/latest/`). No se versiona
   (208 MB).
2. `python manage.py extract_fma_relations --source /ruta/a/fma.owl`. El comando comprueba la
   suma SHA-256 del archivo y la versión declarada antes de leerlo, y toma las estructuras de
   `apps/anatomy/data/bodyparts3d/*_structures.json` que tienen concepto FMA.
3. Revisar el diff del JSON: cada relación nueva o retirada debe poder explicarse con sus
   aserciones.

## Qué contiene y qué no

- **De FMA:** cada relación, con todas las aserciones que la respaldan (sujeto, propiedad y
  objeto, con sus etiquetas inglesas) y, si el objeto no es una estructura del proyecto, el
  camino recorrido hasta ella.
- **Del proyecto (ADR 0036):** la correspondencia de las clases de FMA con las estructuras (el
  antepasado IS-A más cercano: «Right humerus» → «Humerus»; por «parte de» para origen, inserción
  y uniones; por `branch_of` para la irrigación y el drenaje; hasta el nervio con nombre para la
  inervación), el orden canónico de las simétricas y las exclusiones (reflexivas y las que la
  regla del proyecto no admite).
- **Hoy:** 909 relaciones entre las 1043 estructuras con concepto FMA (173 articulaciones, 39
  orígenes, 24 inserciones, 10 uniones, 227 inervaciones, 119 irrigaciones, 200 ramas, 109
  drenajes venosos y 8 continuidades), 77 nervios con nombre sin modelo 3D y 9 exclusiones.
- **Sin completar con suposiciones:** lo que FMA no declara no aparece (por ejemplo, el origen
  y la inserción del bíceps braquial). La revisión académica está pendiente (ADR 0032).
