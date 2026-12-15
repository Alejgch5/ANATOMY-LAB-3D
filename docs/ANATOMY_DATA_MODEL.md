# Modelo de conocimiento anatómico

> **Implementado en la Fase 2.** Cubre las secciones 6, 7, 10, 14 y 17 del documento
> maestro. La base está preparada para todos los sistemas, pero **no contiene contenido
> anatómico real**: solo los catálogos de navegación del documento maestro y, en
> desarrollo, datos marcados como ficticios. Los puntos señalados como **pendiente del
> revisor** deben confirmarse con un revisor anatómico antes de publicar contenido real.

## Principios

1. La anatomía es una **red de estructuras relacionadas**, no un conjunto de fichas sueltas.
2. Cada estructura tiene **identidad estable**: un UUID y un código legible (`AL-000001`),
   independientes del idioma y del modelo 3D.
3. Cada relación tiene un **tipo con significado explícito**, fuentes y su propia revisión.
4. Todo está **normalizado**: un hecho que ya expresa una relación no se repite en otra
   tabla (ADR 0014).
5. **No se inventan nombres**: Terminologia Anatomica es la referencia de normalización y
   los nombres latinos quedan vacíos hasta resolver su licencia ([LICENSING](LICENSING.md)).
6. **Nada se publica sin referencias verificables y revisión de otra persona** (ADR 0012).

## Mapa del modelo

```mermaid
erDiagram
  anatomical_structures ||--o{ structure_names : "nombres"
  anatomical_structures ||--o{ structure_systems : "sistemas"
  anatomical_structures ||--o{ structure_regions : "regiones"
  anatomical_structures ||--o{ structure_hierarchies : "padres (unidad del hijo)"
  anatomical_structures ||--o{ structure_external_ids : "TA2, FMA"
  anatomical_structures ||--o| muscle_details : "detalle según el tipo"
  anatomical_structures ||--o{ anatomical_landmarks : "accidentes"
  anatomical_structures ||--o{ anatomical_variants : "variantes"
  anatomical_structures ||--o{ citations : "citas"
  anatomical_structures ||--o{ structure_relationships : "origen o destino"
  structure_relationships }o--|| relationship_types : "tipo"
  structure_relationships ||--o{ citations : "citas"
  citations }o--|| bibliographic_sources : "fuente"
  anatomical_structures ||--o{ asset_structure_map : "nodos 3D"
  asset_structure_map }o--|| anatomical_assets : "activo"
  anatomical_assets }o--|| provenance_records : "procedencia"
```

## Catálogos

| Catálogo                 | Contenido sembrado                   | Notas                                                                                                                                                  |
| ------------------------ | ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `anatomical_systems`     | Los 15 sistemas de la sección 6.1    | Código estable (`skeletal`, `muscular`...), nombres en español e inglés                                                                                |
| `anatomical_regions`     | Las 24 regiones de la sección 6.2    | Jerárquica: «hombro» dentro de «miembro superior». La jerarquía sigue la agrupación del documento maestro y es **provisional (pendiente del revisor)** |
| `anatomical_disciplines` | Las 13 disciplinas de la sección 6.3 | Las usarán el aprendizaje y la anatomía clínica (Fases 5-6)                                                                                            |
| `relationship_types`     | 16 tipos con su inverso              | Ver [Relaciones](#relaciones)                                                                                                                          |

Los catálogos se editan en la administración (no se borran: se desactivan). Crear los
catálogos no equivale a cobertura anatómica: la cobertura se medirá por estructuras
publicadas por sistema y región.

## Estructura anatómica

`anatomical_structures` es la entidad central y una unidad editorial.

| Campo                      | Implementación                                                                                                                                                                                                                      |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| UUID y código único        | `id` (UUID) y `code` (`AL-000001`, de una secuencia de PostgreSQL)                                                                                                                                                                  |
| Nombre preferido           | En `structure_names` (uno por idioma)                                                                                                                                                                                               |
| Tipo                       | Los 15 del documento maestro más 7 justificados: `PLEXUS`, `GANGLION`, `NUCLEUS`, `TRACT`, `MEMBRANE`, `SPACE` y `COMPARTMENT` (neuroanatomía, compartimentos musculares, cavidades y espacios por los que pasan otras estructuras) |
| Descripción                | `description_es/en`, además de `function_es/en` y `clinical_notes_es/en` (función y aplicación clínica de la ficha, sección 15)                                                                                                     |
| Sistema y región           | Muchos a muchos (`structure_systems`, `structure_regions`) con un principal como máximo                                                                                                                                             |
| Jerarquía                  | `structure_hierarchies` (`PART_OF` o `IS_A`), sin ciclos                                                                                                                                                                            |
| Estado editorial y versión | Flujo de la sección 17; `version`, `is_live`; historial en `content_versions`                                                                                                                                                       |
| Nivel de precisión         | Estructura principal, parte o detalle fino. **Interpretación provisional (pendiente del revisor)**: el documento maestro no lo define                                                                                               |
| Capa 3D                    | Una de las 13 capas del visor; se propone según el tipo (músculo → «músculos»)                                                                                                                                                      |
| Fuente                     | Citas (`citations`)                                                                                                                                                                                                                 |
| Identificadores externos   | `structure_external_ids` (TA2, TA98, FMA, otros), únicos por sistema                                                                                                                                                                |
| Datos ficticios            | `is_fictitious`: solo publicable donde los ajustes lo permiten, nunca en producción                                                                                                                                                 |

### Nombres y terminología

`structure_names`: idioma (`es`, `en`, `la`), tipo (preferido, sinónimo, epónimo,
abreviatura, término en desuso), texto, fuente terminológica y localización en la fuente.
Como mucho un nombre preferido por idioma; un mismo texto no se repite en el mismo idioma,
aunque cambien las mayúsculas. La búsqueda pública ignora tildes y mayúsculas.

### Información específica por tipo

Solo atributos propios; lo relacional sale de las relaciones (ADR 0014).

| Tipo (tabla)                            | Atributos guardados                                                                                                | De relaciones u otras tablas                                                                                               |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------- |
| Músculo (`muscle_details`)              | Acción                                                                                                             | Origen (`ORIGINATES_FROM`), inserción (`INSERTS_INTO`), inervación, irrigación, compartimento (`LOCATED_IN`), variaciones  |
| Nervio y plexo (`nerve_details`)        | Raíces, tipo de fibras, trayecto                                                                                   | Ramas (`BRANCH_OF`), plexo, territorios motor y sensitivo (`INNERVATES` con calificador)                                   |
| Hueso (`bone_details`)                  | Forma                                                                                                              | Caras, bordes y accidentes (`anatomical_landmarks`), articulaciones (`ARTICULATES_WITH`), inserciones                      |
| Articulación (`joint_details`)          | Clase estructural, subtipo sinovial, cápsula, ejes, movimientos, estabilidad, superficies articulares (accidentes) | Ligamentos (jerarquía `PART_OF`)                                                                                           |
| Arteria, vena y vaso (`vessel_details`) | Trayecto                                                                                                           | Origen y ramas (`BRANCH_OF`), anastomosis (`ANASTOMOSES_WITH`), territorio (`SUPPLIES`), afluentes y drenaje (`DRAINS_TO`) |
| Órgano y glándula (`organ_details`)     | Ubicación descriptiva                                                                                              | Ubicación precisa (`LOCATED_IN`), caras y bordes (accidentes), irrigación, drenaje venoso y linfático, inervación          |
| Ligamento (`ligament_details`)          | Tipo (capsular, extracapsular, intracapsular, visceral)                                                            | Inserciones (`ATTACHED_TO`)                                                                                                |

Las lesiones relacionadas con un nervio se tratarán en la anatomía clínica (Fase 6); hasta
entonces caben en la aplicación clínica de la ficha.

### Accidentes y variantes

- `anatomical_landmarks`: accidentes y referencias de una estructura. Tipos: cara, borde,
  apófisis, tuberosidad, cóndilo, fosa, agujero, carilla, referencia de superficie y otros.
  Tienen nombre en tres idiomas e indican si son palpables (anatomía de superficie). Las
  relaciones y las citas pueden apuntar a un accidente concreto.
- `anatomical_variants`: variaciones documentadas, con prevalencia opcional (0-100 %) que
  debe ir respaldada por una cita.

## Relaciones

`structure_relationships` es una unidad editorial propia: origen, destino, tipo,
descripción, citas, estado de verificación y fecha de revisión (sección 7.3).

| Tipo guardado      | Inverso (vista)          | Categoría   | Calificador                                |
| ------------------ | ------------------------ | ----------- | ------------------------------------------ |
| `INNERVATES`       | `INNERVATED_BY`          | Funcional   | Motor, sensitivo, simpático, parasimpático |
| `SUPPLIES`         | `IRRIGATED_BY`           | Funcional   | —                                          |
| `DRAINS_TO`        | `RECEIVES_DRAINAGE_FROM` | Funcional   | Venoso, linfático                          |
| `ORIGINATES_FROM`  | `GIVES_ORIGIN_TO`        | Estructural | —                                          |
| `INSERTS_INTO`     | `RECEIVES_INSERTION_OF`  | Estructural | —                                          |
| `ATTACHED_TO`      | `HAS_ATTACHED`           | Estructural | —                                          |
| `BRANCH_OF`        | `HAS_BRANCH`             | Estructural | —                                          |
| `CONTINUES_AS`     | `CONTINUATION_OF`        | Estructural | —                                          |
| `ARTICULATES_WITH` | Simétrica                | Estructural | —                                          |
| `ANASTOMOSES_WITH` | Simétrica (ampliación)   | Estructural | —                                          |
| `LOCATED_IN`       | `CONTAINS`               | Topográfica | —                                          |
| `PASSES_THROUGH`   | `TRAVERSED_BY`           | Topográfica | —                                          |
| `ADJACENT_TO`      | Simétrica                | Topográfica | —                                          |
| `SUPERFICIAL_TO`   | `DEEP_TO`                | Topográfica | —                                          |
| `MEDIAL_TO`        | `LATERAL_TO`             | Topográfica | —                                          |
| `ANTERIOR_TO`      | `POSTERIOR_TO`           | Topográfica | —                                          |

Los 20 tipos del documento maestro están disponibles: 15 como tipos guardados y 5 como
vistas inversas. Las relaciones pueden precisar el **accidente** de cada extremo, una
**región de contexto** y una **nota de contexto** (las relaciones espaciales dependen del
nivel). Las simétricas se guardan una sola vez.

**Fuente de las relaciones reales:** FMA 5.1.0 (ADR 0036). Cada relación importada cita la
base de datos FMA con las aserciones que la respaldan; las clases con lado de FMA se asignan a
la estructura genérica y las que quedarían reflexivas (izquierda con derecha) no se guardan.
Hoy, 909 relaciones en todo el cuerpo: `articulates_with` → `ARTICULATES_WITH`,
`has_origin` → `ORIGINATES_FROM`, `has_insertion` → `INSERTS_INTO`, `attaches_to` →
`ATTACHED_TO`, `nerve_supply` → `INNERVATES` (sin calificador: FMA no distingue fibras),
`arterial_supply` → `SUPPLIES`, `venous_drainage` y `tributary_of` → `DRAINS_TO` (venoso),
`branch_of` → `BRANCH_OF` y `continuous_distally_with` → `CONTINUES_AS`. La ficha agrupa las
uniones sin origen ni inserción precisados y la inervación sin calificar en secciones propias.
Los nervios con nombre que la inervación necesita y que BodyParts3D no modela son estructuras
sin modelo 3D (sin mapeo en ningún activo).

**Pendiente del revisor:**

- las relaciones importadas de FMA y su correspondencia con las estructuras genéricas;
- la interpretación de `SUPPLIES` como irrigación;
- los calificadores;
- `ANASTOMOSES_WITH`;
- las reglas de dominio de `apps/anatomy/rules.py` (qué tipos de estructura admite cada
  relación).

## Referencias

- `bibliographic_sources`: tipo, autores, título, edición, año, editorial o revista,
  identificadores (DOI, PMID, ISBN, URL). Normaliza el DOI y el ISBN. Una fuente es
  **verificable** si tiene al menos un identificador.
- `citations` (AnatomicalCitation): une una fuente con una unidad editorial (estructura o
  relación) y, opcionalmente, con un accidente o una variante de esa estructura, el dato
  que respalda y su localización (página, figura...).
- PubMed se usa para localizar y citar; no se copia contenido de las obras.

## Flujo editorial

```mermaid
stateDiagram-v2
  [*] --> DRAFT
  DRAFT --> UNDER_REVIEW: enviar a revisión
  UNDER_REVIEW --> DRAFT: volver a borrador / solicitar cambios (con nota)
  UNDER_REVIEW --> VERIFIED: verificar (otra persona)
  VERIFIED --> DRAFT: volver a borrador
  VERIFIED --> PUBLISHED: publicar (versión e instantánea)
  PUBLISHED --> DRAFT: iniciar una revisión (lo publicado sigue visible)
  DRAFT --> DEPRECATED: retirar (con nota, si se publicó antes)
  PUBLISHED --> DEPRECATED: retirar (con nota)
  DEPRECATED --> DRAFT: reactivar
```

Requisitos para enviar y para publicar (`apps/anatomy/services/validation.py`):

- **Estructura:**
  - nombre preferido en español y en inglés;
  - al menos un sistema;
  - descripción en español;
  - nombre en inglés de cada accidente;
  - solo el detalle que corresponde a su tipo;
  - al menos una cita con fuente verificable;
  - sin mezclar contenido real con fuentes o padres ficticios.
- **Relación:**
  - las reglas de su tipo;
  - al menos una cita verificable;
  - sin unir estructuras ficticias si la relación es real.
- **Publicar** exige además que el entorno admita datos ficticios cuando la unidad lo es.

Quien verifica no puede ser quien envió. Cada transición queda en `audit_logs`. Cada
publicación y cada retirada guardan una instantánea en `content_versions`. Los estudiantes
solo ven el modelo de lectura publicado (ADR 0012). Guía práctica:
[EDITORIAL_GUIDE](anatomy/EDITORIAL_GUIDE.md).

## Activos 3D e identificadores

- `provenance_records`: registro central de procedencia (los 10 pasos de la sección 14).
  Lo aprueba solo un administrador del sistema y únicamente con todos los pasos completos.
- `anatomical_assets` y `anatomical_asset_files`: activos y sus archivos por nivel de
  detalle, guardados en un almacenamiento S3 compatible (`ANATOMY_ASSETS_BASE_URL`). Un
  activo solo se aprueba con procedencia aprobada que permita el uso comercial.
- `asset_structure_map`: nodo ↔ estructura, con lateralidad y verificación propia
  (ADR 0015). El manifiesto del visor se genera desde aquí
  ([3D_ENGINE](3D_ENGINE.md#manifiestos)).

## Reportes de errores

`content_reports`: cualquier usuario autenticado puede reportar un error en contenido
publicado (terminología, contenido, relación, referencia, modelo 3D u otro). Los editores
los gestionan en la administración y queda registrado quién los resuelve y cuándo.

## Datos de prueba

- Los datos de desarrollo y pruebas llevan `is_fictitious` y el prefijo
  `[FICTICIO]`/`[FICTITIOUS]`, y usan fuentes de `example.com`.
- `python manage.py seed_fictitious_content` crea una red ficticia publicada: 12 estructuras
  con detalles por tipo (trayectos, acción, articulación con sus superficies, accidentes), 20
  relaciones (inervación motora y sensitiva, irrigación, drenaje, origen e inserción con su
  accidente, ramas, vecindad...) y un activo con 20 nodos (desde la Fase 4). Desde la Fase 5
  añade una imagen (esquema geométrico con texto alternativo), dos lecciones, un recorrido
  guiado y una disección guiada que **no es un protocolo de disección**. Solo funciona donde
  `ANATOMY_ALLOW_FICTITIOUS_CONTENT` está activado; producción lo prohíbe siempre.
- Las pruebas validan la estructura y las reglas de los datos, no su veracidad anatómica.

## De los datos a la ficha (Fase 4)

La web presenta cada estructura con los atributos de su tipo (sección 7.4) a partir de la ficha
publicada y de sus relaciones: lo que conecta dos estructuras sale de las relaciones (origen,
inserción, inervación, territorios...) y el resto de los detalles por tipo. La correspondencia
completa y las secciones propuestas están en el
[ADR 0022](decisions/0022-ficha-por-tipo-a-partir-de-relaciones-tipadas.md), pendiente, como
las reglas de este documento, del revisor anatómico.

## Del contenido anatómico al aprendizaje (Fase 5)

Las actividades de aprendizaje (lecciones, recorridos guiados y disecciones guiadas) no
duplican conocimiento anatómico: enlazan con estructuras publicadas, que aportan sus nombres,
y con el modelo 3D y su mapeo de nodos, que determina qué puede mostrar cada escena. Al
publicar una actividad se guardan los nombres vigentes en ese momento
([ADR 0029](decisions/0029-contenido-de-aprendizaje-y-su-publicacion.md)). El glosario son los
nombres publicados de las estructuras, y la bibliografía de la biblioteca, las fuentes que cita
el contenido publicado: ninguno de los dos se edita aparte.

## Cuestiones abiertas (revisor anatómico)

El responsable del proyecto decidió el 9-12-2026 que las revise un revisor académico
([ADR 0025](decisions/0025-proceso-de-revision-academica.md)). El
[registro de revisión académica](anatomy/ACADEMIC_REVIEW.md) las sigue una a una.

1. Jerarquía provisional de las regiones.
2. Significado de «nivel de precisión».
3. Interpretación de `SUPPLIES`, calificadores y `ANASTOMOSES_WITH`.
4. Reglas de dominio de las relaciones.
5. Formato definitivo del código único (hoy `AL-` y seis cifras).
6. Licencia de la terminología en español (y, con ella, los nombres latinos).
7. Correspondencia entre relaciones y secciones de la ficha por tipo (ADR 0022).
