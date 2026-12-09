# 0022. Ficha anatómica por tipo construida a partir de las relaciones tipadas

- Estado: Aceptada (la correspondencia entre relaciones y secciones está pendiente del revisor
  anatómico)
- Fecha: 2026-12-09

## Problema

La sección 7.4 del documento maestro enumera lo que debe mostrar la ficha de cada tipo de
estructura: origen, inserción e inervación de un músculo; raíces, trayecto, plexos y
territorios de un nervio; caras, bordes y articulaciones de un hueso, etc. El modelo de la
Fase 2 (ADR 0014) guarda **una sola vez** lo que conecta dos estructuras, como relación tipada
con su sentido canónico, y deja en las tablas de detalle solo los atributos que no son
relaciones (acción, trayecto, cápsula...). Hay que decidir dónde se convierte esa información
normalizada en las secciones de la ficha.

## Alternativas

1. **Columnas por tipo en el backend:** la publicación calcula «origen», «inserción»... y
   las guarda en la instantánea. Repite datos que ya están en las relaciones y obliga a migrar
   cada vez que cambie la organización de la ficha.
2. **Módulo puro en el cliente:** la ficha publicada y sus relaciones (dos endpoints que ya
   existen) se convierten en secciones con una tabla de correspondencias probada.
3. **Sin secciones por tipo:** mostrar todas las relaciones agrupadas por tipo. No cumple la
   sección 7.4.

## Decisión

Opción 2: `apps/web/src/features/atlas/card/sections.ts` (`buildCardModel`) recibe la ficha
(`GET /structures/{id}/`) y las relaciones vistas desde la estructura
(`GET /structures/{id}/relations/`) y devuelve, para el tipo de la estructura:

- las **secciones** en el orden de la sección 7.4 (también las vacías, que la ficha completa
  muestra como «Sin datos publicados» y la ficha compacta del visor omite);
- los **datos de cabecera** (tipo de fibras, forma del hueso, tipo de ligamento);
- las **relaciones restantes**, que forman la sección «Relaciones», agrupadas por categoría
  (funcional, estructural, topográfica) y por tipo;
- la **jerarquía** (padres e hijas) que no ha usado ninguna sección.

Cada relación aparece una sola vez: la reclama la primera sección del perfil cuya regla la
admite (tipo visto desde la estructura y, si hace falta, calificador o tipo de la estructura
relacionada). Una vecina de la jerarquía que ya aparece como relación de la sección no se
repite.

| Tipo                   | Sección (7.4)                           | Fuente                                                                        |
| ---------------------- | --------------------------------------- | ----------------------------------------------------------------------------- |
| Músculo                | Origen                                  | `ORIGINATES_FROM` (con el accidente del destino)                              |
|                        | Inserción                               | `INSERTS_INTO`                                                                |
|                        | Acción                                  | `details.action`                                                              |
|                        | Inervación                              | `INNERVATED_BY` (con su calificador)                                          |
|                        | Irrigación                              | `IRRIGATED_BY`                                                                |
|                        | Compartimento                           | `LOCATED_IN` hacia un `COMPARTMENT` y padres de tipo `COMPARTMENT`            |
|                        | Variaciones                             | `variants`                                                                    |
| Nervio, plexo, ganglio | Origen                                  | `ORIGINATES_FROM`, `CONTINUATION_OF` y `BRANCH_OF` de algo que no es un plexo |
|                        | Raíces                                  | `details.roots`                                                               |
|                        | Trayecto                                | `details.trajectory` y `PASSES_THROUGH`                                       |
|                        | Ramas                                   | `HAS_BRANCH`                                                                  |
|                        | Plexos                                  | `BRANCH_OF` hacia un `PLEXUS` y padres de tipo `PLEXUS`                       |
|                        | Territorio motor / sensitivo            | `INNERVATES` con calificador `MOTOR` / `SENSORY`                              |
|                        | Lesiones relacionadas                   | `clinical_notes` (no se repite como «Aplicación clínica»)                     |
| Hueso                  | Caras / Bordes / Accidentes óseos       | Accidentes `FACE` / `BORDER` / el resto                                       |
|                        | Articulaciones                          | `ARTICULATES_WITH` y vecinas de tipo `JOINT`                                  |
|                        | Inserciones musculares                  | `GIVES_ORIGIN_TO`, `RECEIVES_INSERTION_OF`, `HAS_ATTACHED`                    |
| Articulación           | Tipo                                    | `joint_class` y `synovial_subtype`                                            |
|                        | Superficies articulares                 | `details.articular_surfaces`                                                  |
|                        | Cápsula, ejes, movimientos, estabilidad | Detalles de la articulación                                                   |
|                        | Ligamentos                              | Relaciones con un `LIGAMENT` y vecinas de tipo `LIGAMENT`                     |
| Arteria                | Origen                                  | `ORIGINATES_FROM`, `BRANCH_OF`, `CONTINUATION_OF`                             |
|                        | Trayecto / Ramas / Anastomosis          | Trayecto y `PASSES_THROUGH` / `HAS_BRANCH` / `ANASTOMOSES_WITH`               |
|                        | Territorio irrigado                     | `SUPPLIES`                                                                    |
| Vena                   | Origen                                  | `ORIGINATES_FROM`, `CONTINUATION_OF`                                          |
|                        | Afluentes                               | `HAS_BRANCH` y `RECEIVES_DRAINAGE_FROM` desde un vaso                         |
|                        | Trayecto / Drenaje                      | Trayecto y `PASSES_THROUGH` / `DRAINS_TO`, `CONTINUES_AS`, `BRANCH_OF`        |
| Órgano, glándula       | Ubicación / Caras / Bordes              | `details.location` / accidentes `FACE` / `BORDER`                             |
|                        | Irrigación / Inervación                 | `IRRIGATED_BY` / `INNERVATED_BY`                                              |
|                        | Drenaje venoso / linfático              | `DRAINS_TO` con calificador `VENOUS` / `LYMPHATIC`                            |

Son **propuestas** que la sección 7.4 no nombra y que se marcan así hasta la revisión:

- «Territorio drenado» de venas y nódulos linfáticos (`RECEIVES_DRAINAGE_FROM` desde algo que
  no es un vaso: un músculo no es un afluente);
- el vaso genérico (`VESSEL`) usa el perfil de la arteria más «Drenaje»; ligamentos y tendones,
  «Inserciones» (`ATTACHED_TO`, y `INSERTS_INTO` en el tendón); compartimentos y espacios,
  «Contenido» (`CONTAINS`, `TRAVERSED_BY` y sus hijas); el resto de tipos, inervación e
  irrigación;
- los datos de cabecera (tipo de fibras, forma, tipo de ligamento), que el modelo de datos ya
  tenía y la sección 7.4 no enumera.

## Justificación

La verdad sigue estando en un solo sitio (las relaciones), la API no cambia y la organización
de la ficha se puede corregir cuando la revise el revisor anatómico sin migraciones ni
republicar contenido. Al ser un módulo puro, cada perfil se prueba con datos ficticios
(`sections.test.ts`).

## Consecuencias

- La ficha completa (`/atlas/structures/:id`) y la ficha compacta del panel derecho del visor
  comparten el módulo y los componentes de presentación (`CardSections`, `RelationGroups`).
- La aplicación móvil (Fase 7) necesitará la misma correspondencia: se propone moverla
  entonces a un paquete compartido del monorepositorio, sin dependencias de React.
- Si un tipo de relación nuevo no encaja en ningún perfil, aparece en «Relaciones»: no se pierde
  información, pero conviene revisar los perfiles cuando se añadan tipos.
- La ficha muestra un aviso de que su organización es una propuesta pendiente de revisión.
