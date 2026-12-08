# Modelo de conocimiento anatómico

> **Borrador para la Fase 2. No implementado.** Recoge los requisitos de las secciones 6, 7,
> 10 y 17 del documento maestro y las **propuestas** de diseño que deberán aprobarse, junto
> con un revisor anatómico, antes de crear las migraciones. Este documento no contiene datos
> anatómicos: los ejemplos usan marcadores («Estructura A», «Nervio N»), no hechos reales.

## Principios

1. La anatomía se representa como una **red de estructuras relacionadas**, no como fichas
   independientes.
2. Toda estructura tiene **identidad única y estable**, independiente del modelo 3D y del
   idioma.
3. Toda relación tiene un **tipo con significado explícito** y una fuente.
4. Los atributos están **normalizados**: nada de una tabla con cientos de columnas, y nada
   de duplicar un hecho que ya expresa una relación.
5. **No se inventan nombres anatómicos.** Terminologia Anatomica (TA2, FIPAT) es la
   referencia de normalización cuando corresponda.
6. Nada se publica sin **referencias verificables y revisión humana especializada**.

## Alcance

| Catálogo         | Elementos (sección 6)                                                                                                                                                                                                         |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sistemas (15)    | Óseo, articular, muscular, nervioso central, nervioso periférico, cardiovascular, linfático, respiratorio, digestivo, urinario, endocrino, reproductor masculino, reproductor femenino, tegumentario, órganos de los sentidos |
| Regiones (24)    | Cabeza, cráneo, cara, cuello, dorso, columna vertebral, tórax, abdomen, pelvis, periné, miembro superior, hombro, brazo, codo, antebrazo, muñeca, mano, miembro inferior, cadera, muslo, rodilla, pierna, tobillo, pie        |
| Disciplinas (13) | General, descriptiva, sistemática, regional, topográfica, funcional, neuroanatomía, de superficie, seccional, radiológica, clínica, aplicada, variaciones anatómicas                                                          |

- **Propuesta:** las regiones forman una jerarquía (`parent_id`): «hombro» pertenece a
  «miembro superior». Una estructura puede pertenecer a **varios** sistemas y regiones
  (relaciones muchos a muchos), como pide la sección 6.2.
- Crear los catálogos no equivale a tener cobertura anatómica: la cobertura se medirá por
  estructuras publicadas y revisadas por sistema y región (sección 26).

## Entidades

| Entidad (tabla)                                                                                             | Responsabilidad                                                                     |
| ----------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| `AnatomicalSystem` (`anatomical_systems`)                                                                   | Catálogo de sistemas                                                                |
| `AnatomicalRegion` (`anatomical_regions`)                                                                   | Catálogo jerárquico de regiones                                                     |
| `AnatomicalStructure` (`anatomical_structures`)                                                             | Entidad central: identidad, tipo, estado editorial y versión                        |
| `StructureName` (`structure_names`)                                                                         | Nombres por idioma y tipo (preferido, sinónimo, epónimo, abreviatura) con su fuente |
| `StructureHierarchy` (`structure_hierarchies`)                                                              | Jerarquía padre-hijo entre estructuras                                              |
| `StructureRelationship` (`structure_relationships`)                                                         | Relaciones tipadas entre estructuras                                                |
| `MuscleDetail`, `NerveDetail`, `BoneDetail`, `JointDetail`, `VesselDetail`, `OrganDetail`, `LigamentDetail` | Atributos propios de cada tipo (relación 1:1 con la estructura)                     |
| `AnatomicalLandmark` (`anatomical_landmarks`)                                                               | Accidentes y referencias (óseos, de superficie)                                     |
| `AnatomicalVariant` (`anatomical_variants`)                                                                 | Variaciones de una estructura o de una relación                                     |
| `AnatomicalAsset` (`anatomical_assets`)                                                                     | Activo 3D versionado con su procedencia y licencia                                  |
| `AssetStructureMapping` (`asset_structure_map`)                                                             | Nodo de un activo ↔ estructura                                                      |
| `BibliographicSource` (`bibliographic_sources`)                                                             | Fuentes (libros, artículos, estándares terminológicos)                              |
| `AnatomicalCitation` (`citations`)                                                                          | Cita de una fuente que respalda un dato concreto                                    |

## Estructura anatómica central

Campos exigidos (sección 7.2) y cómo se proponen:

| Campo                            | Propuesta                                                                                                                                                                               |
| -------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| UUID                             | Clave primaria; identidad interna y de la API                                                                                                                                           |
| Código único                     | `code` legible y estable (formato por decidir), además de identificadores externos (TA2, FMA) en `structure_external_ids`                                                               |
| Nombre preferido                 | En `structure_names` (uno por idioma, con restricción de unicidad); no se duplica en la estructura                                                                                      |
| Tipo                             | Enumeración: `MUSCLE`, `NERVE`, `BONE`, `JOINT`, `ARTERY`, `VEIN`, `ORGAN`, `LIGAMENT`, `CARTILAGE`, `TENDON`, `FASCIA`, `GLAND`, `LYMPH_NODE`, `VESSEL`, `TISSUE` y otros justificados |
| Descripción                      | Texto por idioma (tabla de traducciones) con su fuente                                                                                                                                  |
| Sistema y región                 | Relaciones muchos a muchos                                                                                                                                                              |
| Jerarquía                        | `structure_hierarchies`                                                                                                                                                                 |
| Estado editorial                 | `DRAFT`, `UNDER_REVIEW`, `VERIFIED`, `PUBLISHED`, `DEPRECATED`                                                                                                                          |
| Nivel de precisión               | **Ambigüedad:** el documento maestro no lo define. Propuesta: nivel de detalle (estructura principal, parte, detalle fino) para filtrar por curso y por LOD. Requiere confirmación      |
| Fuente                           | Citas (`citations`)                                                                                                                                                                     |
| Fecha de actualización y versión | `updated_at` y `version`; cada publicación guarda una instantánea en `content_versions`                                                                                                 |

## Terminología

- Idiomas de los nombres: español, inglés y **latín** (TA). La interfaz solo tiene español
  e inglés.
- Tipos de nombre: preferido, sinónimo, epónimo y abreviatura. Exactamente un nombre
  preferido por idioma y estructura.
- Cada nombre registra su fuente terminológica. **Pendiente legal:** las traducciones al
  español de la terminología pueden tener derechos de autor; ver [LICENSING](LICENSING.md).

## Jerarquía

**Propuesta:** distinguir el tipo de jerarquía, como hace la FMA: `PART_OF` (partonomía:
una parte de un órgano) frente a `IS_A` (clasificación). Debe ser un grafo acíclico; la
aplicación rechazará ciclos.

## Relaciones

Cada relación incluye (sección 7.3): estructura de origen, estructura de destino, tipo,
descripción, fuente bibliográfica, estado de verificación y fecha de revisión.

### Sentido canónico (propuesta)

Los 20 tipos del documento maestro incluyen pares inversos. Guardar ambos sentidos
duplicaría datos y permitiría incoherencias. **Propuesta:** un catálogo `relationship_types`
con 15 tipos que se guardan y su etiqueta inversa; la API ofrece las dos vistas, de modo que
los 20 nombres siguen disponibles para consultar y filtrar.

| Tipo guardado      | Inverso (solo vista)     | Categoría   |
| ------------------ | ------------------------ | ----------- |
| `INNERVATES`       | `INNERVATED_BY`          | Funcional   |
| `SUPPLIES`         | `IRRIGATED_BY`           | Funcional   |
| `DRAINS_TO`        | «recibe el drenaje de»   | Funcional   |
| `ORIGINATES_FROM`  | «da origen a»            | Estructural |
| `INSERTS_INTO`     | «recibe la inserción de» | Estructural |
| `ATTACHED_TO`      | «tiene unido»            | Estructural |
| `BRANCH_OF`        | «da la rama»             | Estructural |
| `CONTINUES_AS`     | «continuación de»        | Estructural |
| `ARTICULATES_WITH` | Simétrico                | Estructural |
| `LOCATED_IN`       | «contiene»               | Topográfica |
| `PASSES_THROUGH`   | «es atravesado por»      | Topográfica |
| `ADJACENT_TO`      | Simétrico                | Topográfica |
| `SUPERFICIAL_TO`   | `DEEP_TO`                | Topográfica |
| `MEDIAL_TO`        | `LATERAL_TO`             | Topográfica |
| `ANTERIOR_TO`      | `POSTERIOR_TO`           | Topográfica |

Puntos que debe confirmar el revisor anatómico:

- **Interpretación de `SUPPLIES`:** en inglés se usa tanto para arterias como para nervios.
  Se propone reservarlo para la irrigación (inverso de `IRRIGATED_BY`) y usar `INNERVATES`
  para los nervios.
- **Calificadores:** `INNERVATES` necesita la modalidad (motora, sensitiva, autónoma) para
  los territorios motor y sensitivo; `DRAINS_TO`, el tipo de drenaje (venoso o linfático).
- **Contexto de las relaciones topográficas:** una relación espacial puede ser cierta a un
  nivel y falsa a otro. Se proponen campos de contexto (región o nivel y nota), asumiendo
  siempre la posición anatómica.
- **Tipos adicionales justificados:** las anastomosis arteriales (sección 7.4) no tienen
  tipo en la lista; se propone `ANASTOMOSES_WITH` (simétrico).

La categoría del catálogo evita confundir relaciones topográficas con funcionales.

## Información específica por tipo

Regla (**propuesta**): lo que ya es una relación no se repite en la tabla de detalle. Las
tablas de detalle guardan solo los atributos propios.

| Tipo         | Atributos en la tabla de detalle              | Datos que salen de relaciones u otras tablas                                                                                               |
| ------------ | --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Músculo      | Acción, compartimento                         | Origen (`ORIGINATES_FROM`), inserción (`INSERTS_INTO`), inervación, irrigación, relaciones, variaciones (`anatomical_variants`)            |
| Nervio       | Raíces, trayecto                              | Ramas (`BRANCH_OF`), plexo, territorios motor y sensitivo (`INNERVATES` con modalidad), relaciones; lesiones relacionadas (módulo clínico) |
| Hueso        | Caras, bordes                                 | Accidentes (`anatomical_landmarks`), articulaciones (`ARTICULATES_WITH`), inserciones (inverso de `INSERTS_INTO`), relaciones              |
| Articulación | Tipo, ejes, movimientos, estabilidad, cápsula | Superficies (estructuras o accidentes), ligamentos (`ATTACHED_TO` y jerarquía)                                                             |
| Arteria      | Trayecto                                      | Origen y ramas (`BRANCH_OF`), anastomosis, territorio (`SUPPLIES`)                                                                         |
| Vena         | Trayecto                                      | Afluentes (inverso de `DRAINS_TO`), drenaje (`DRAINS_TO`)                                                                                  |
| Órgano       | Caras, bordes                                 | Ubicación (`LOCATED_IN`), relaciones, irrigación, drenaje venoso y linfático, inervación                                                   |
| Ligamento    | Función                                       | Inserciones (`ATTACHED_TO`)                                                                                                                |

Los textos (acción, trayecto...) son multilingües y cada uno lleva su cita.

## Activos 3D e identificadores

- El contenido referencia **estructuras**, nunca nombres de nodos de Blender, para que los
  modelos puedan sustituirse sin romper el contenido (principio 5).
- `asset_structure_map` relaciona cada nodo de cada versión de un activo con su estructura,
  con estado de verificación de la correspondencia (paso 6 del flujo editorial).
- Los manifiestos que consume el visor se generan a partir de esta tabla
  ([3D_ENGINE](3D_ENGINE.md#manifiestos)).
- Un activo solo se registra si tiene entrada aprobada en el registro de procedencia
  ([LICENSING](LICENSING.md)).

## Referencias

- `bibliographic_sources`: tipo (libro, artículo, atlas, estándar terminológico), autores,
  título, edición, año, editorial e identificadores (DOI, PMID, ISBN, URL).
- `citations`: une una fuente con el dato concreto que respalda (estructura, nombre,
  relación, detalle o variante) y su localización (página, figura, sección).
- PubMed se usa para localizar y citar artículos, no como fuente de contenido que se copia.
- El tutor (módulo 11) solo podrá citar fuentes de esta tabla: no inventa referencias.

## Flujo editorial

```mermaid
stateDiagram-v2
  [*] --> DRAFT
  DRAFT --> UNDER_REVIEW: el editor envía a revisión
  UNDER_REVIEW --> DRAFT: el revisor pide cambios
  UNDER_REVIEW --> VERIFIED: revisión humana especializada
  VERIFIED --> PUBLISHED: aprobación y registro de versión
  PUBLISHED --> UNDER_REVIEW: corrección
  PUBLISHED --> DEPRECATED: retirada
  DEPRECATED --> [*]
```

Proceso (sección 17): crear contenido → incorporar referencias → revisar terminología →
validar la información anatómica → revisar relaciones → verificar la correspondencia con el
modelo 3D → aprobar → publicar → registrar versión.

**Propuestas:**

- Principio de cuatro ojos: quien revisa no puede ser quien redactó.
- Requisitos para `PUBLISHED`: al menos una referencia verificable por dato, terminología
  revisada, relaciones revisadas y correspondencia 3D verificada (si tiene modelo).
- Solo el contenido `PUBLISHED` se muestra a estudiantes; la IA nunca cambia un estado.
- Mecanismo de reporte de errores (`content_reports`) accesible desde cada ficha.
- `audit_logs` registra quién cambió qué y cuándo.

## Datos de prueba

- Las fixtures y seeders de desarrollo usan nombres con el prefijo `[FICTICIO]`, nunca
  pasan de `DRAFT` y no se cargan en producción.
- Las pruebas automáticas validan la estructura de los datos, no la veracidad anatómica.

## Cuestiones abiertas para la Fase 2

1. Revisor anatómico humano y su rol en la plataforma.
2. Formato del código único y política de identificadores externos (TA2, FMA).
3. Definición del «nivel de precisión».
4. Confirmación del sentido canónico, los calificadores y `ANASTOMOSES_WITH`.
5. Licencia de la terminología en español.
6. Modelo de traducciones (tablas por entidad frente a una tabla genérica).
