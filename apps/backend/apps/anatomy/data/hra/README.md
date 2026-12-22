# Datos del cuerpo femenino del Human Reference Atlas (ADR 0039)

Los usa `python manage.py import_hra`. Material de terceros: «3D Reference Organ Set for United,
Female» v1.10, de Kristen Browne y Heidi Schlehlein, Human Reference Atlas (HuBMAP, NIH),
<https://doi.org/10.48539/HBM637.DWBM.744>, con licencia **CC BY 4.0**. Procedencia: la ficha del
HRA en el [registro de procedencia](../../../../../../docs/licensing/PROVENANCE_REGISTER.md)
(PRV-0006 en una base de datos nueva). Se incorporó por decisión del responsable del 16-12-2026:
«agrega la anatomía femenina con el Human Reference Atlas».

| Archivo               | Qué es                                                                                                                                                                                                                                         | Quién lo edita                                                                                 |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `hra_nodes.json`      | La fuente verificada (versión, sumas, licencia, autoría, DOI y componentes), los métodos y las correcciones, las 832 mallas que entran con su estructura, su lado y su grupo, las 95 de contexto y el motivo de cada una de las 29 que no entran. | Nadie a mano: `curate_hra` (con el crosswalk del HRA, Uberon, FMA 5.1.0 y la TA2 de Z-Anatomy). |
| `hra_structures.json` | Las 315 estructuras que el proyecto no tenía: tipo, capa, sistemas, regiones, nombres (español e inglés), mallas del HRA y descripción.                                                                                                         | Nadie a mano: `curate_hra` a partir de las reglas y de los nombres.                            |
| `hra_names_es.json`   | Los 179 nombres en español que la TA2 de Z-Anatomy no trae (núcleos pulposos, segmentos de la médula y broncopulmonares, partes del útero y de la mama...).                                                                                    | El equipo editorial, con la revisión académica; después, regenerar la curación.                |
| `hra_model.json`      | Archivos GLB del activo «Cuerpo femenino (Human Reference Atlas)» (tamaños y sumas), las modificaciones, los nodos y las mallas de contexto.                                                                                                    | Nadie a mano: `pnpm --filter @anatomy-lab/asset-tools generate:hra`.                           |

## Cómo se regenera

Hacen falta, del CDN del HRA, la carpeta de la versión v1.10 del conjunto
(`https://cdn.humanatlas.io/digital-objects/ref-organ/united-female/v1.10/`: `graph.json`,
`assets/3d-vh-f-united.glb` y `assets/crosswalk.csv`) y el `graph.nt` de su copia de Uberon
v20261105; además, el `fma.owl` verificado de FMA 5.1.0 y una copia del repositorio de Z-Anatomy
en la revisión fijada (por `TA2.csv`). Las sumas SHA-256 de todo están en
`apps/anatomy/hra/source.py` y se comprueban antes de leer nada.

1. `python manage.py curate_hra --hra <carpeta v1.10> --uberon <graph.nt> --fma <fma.owl>
   --z-anatomy <repositorio>`: el inventario y la curación.
2. `pnpm --filter @anatomy-lab/asset-tools generate:hra --source <carpeta v1.10>`: los tres GLB,
   `ATRIBUCION.txt` y `hra_model.json`.
3. `python manage.py extract_fma_relations --source <fma.owl>`: las relaciones de FMA, también
   entre las estructuras nuevas.

Orden de importación: esqueleto y cuerpo de BodyParts3D, Z-Anatomy, `import_hra` y, al final,
`import_fma_relations` (el HRA reutiliza 208 estructuras de los dos primeros).

## Qué entra y qué no

- **Entran** 832 de las 956 mallas del conjunto, en 523 estructuras: el aparato reproductor
  femenino (útero y sus partes, ovarios, tubas uterinas, vagina, ligamentos del útero y del ovario,
  bolsa vesicouterina), la mama (lóbulos, conductos y senos lactíferos, pezón, areola, tubérculos
  areolares, tejido adiposo y ligamentos suspensorios), los vasos uterinos y el resto del cuerpo
  de la mujer del Visible Human: piel, encéfalo (atlas de Allen), médula espinal por segmentos,
  ojos, vísceras torácicas y abdominales, riñones y vías urinarias, columna, pelvis y rodillas.
- **Contexto** (95 mallas): se ven en el modelo, pero no se pueden seleccionar ni tienen ficha,
  porque nada las identifica (el crosswalk no las incluye y su nombre no coincide con FMA): 82
  regiones profundas del cerebro de Allen (núcleos de la amígdala, del tálamo y del hipotálamo,
  ganglios basales...), segmentos del hígado y ramas de la arteria hepática, los cuernos uterinos,
  la unión cervicovaginal y el núcleo pulposo de la sexta vértebra lumbar de este espécimen; y
  una malla cuya posición contradice su nombre (`CONTEXT_OVERRIDES`).
- **No entran** (motivo en `hra_nodes.json`): la placenta a término (un modelo esculpido que el
  conjunto coloca fuera del cuerpo, por delante del abdomen), el nódulo linfático (elaborado con
  datos de ratón) y los puntos y superficies de referencia del registro espacial (entesis y
  superficies pericondrales de las rodillas).

## Qué es verificable y qué es propuesta

- **De las fuentes:** la geometría; el concepto, por el crosswalk del HRA (FMA directamente, o el
  término de Uberon y su referencia cruzada a FMA en la copia de Uberon del HRA); el nombre inglés
  (FMA o, para 4 estructuras sin concepto en FMA, Uberon); el español de la TA2 de Z-Anatomy
  (traducción de Carlos Torres Villar), sin sus términos latinos ni sus códigos (PRV-0003).
- **Reglas del proyecto** (`apps/anatomy/hra`), cada una documentada en el código y en
  `hra_nodes.json` («methods»): coincidencia del nombre del nodo con una etiqueta o un sinónimo de
  FMA, el homólogo del otro lado y las zonas de un tejido; **seis correcciones** de errores del
  crosswalk comprobados con el nombre, la etiqueta y la posición (dos venas dadas como arterias, las
  venas pulmonares inferiores con los lados cambiados, la descendente anterior dada como rama de la
  arteria pulmonar y la parte superior del duodeno dada como el duodeno entero); una equivalencia
  Uberon → FMA y dos coincidencias por sinónimo rechazadas porque el atlas de Allen distingue
  ambas estructuras.
- **El lado, por la posición:** +X es la izquierda del sujeto (comprobado con el corazón, el bazo,
  el hígado y los riñones). El cerebro de Allen está reflejado y sus nodos «_L» quedan a la
  derecha del sujeto, y los ligamentos redondos del útero tienen los nombres cruzados: en 176
  mallas manda la posición. Las dos mitades de una estructura impar (tercer ventrículo, vermis,
  cuerpo calloso...) son una sola estructura sin lado.
- **Propuesta pendiente de revisión académica:** los 179 nombres españoles de
  `hra_names_es.json`, el grupo, el tipo, la capa, las regiones y las descripciones (ADR 0025 y
  0032).
- **Origen de los componentes:** el cerebro procede del atlas de referencia del cerebro humano del
  Allen Institute (CC BY 4.0 desde su versión 1.3, según su ficha del HRA); la mama es un modelo
  esculpido por una ilustradora con referencia a atlas de anatomía, no de imágenes de un espécimen.
