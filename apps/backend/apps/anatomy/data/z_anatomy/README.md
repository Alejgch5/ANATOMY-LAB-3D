# Datos del cuerpo de Z-Anatomy (ADR 0038)

Los usa `python manage.py import_z_anatomy`. Material de terceros: «Z-Anatomy» – CC BY-SA 4.0,
sobre «BodyParts3D» – The Database Center for Life Science – CC BY 4.0, y «Cranial Nerves and
Foramina» – University of Dundee, CAHID – CC BY 4.0. Procedencia: PRV-0001 en el
[registro de procedencia](../../../../../../docs/licensing/PROVENANCE_REGISTER.md). Solo la
revisión `9a4ec0a5` del repositorio oficial (14-12-2026), anterior a 2027: según la licencia de
referencia de Z-Anatomy, lo publicado desde 2027 es CC BY-NC-SA 4.0. Uso académico por decisión
del responsable del 15-12-2026; los modelos adaptados se distribuyen con CC BY-SA 4.0.

| Archivo                     | Qué es                                                                                                                                                                         | Quién lo edita                                                                                     |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------- |
| `z_anatomy_nodes.json`      | La fuente verificada (revisión, sumas, licencia y atribución), los 2583 objetos que entran con su estructura, su lado, su grupo y sus regiones, y el motivo de cada uno que no. | Nadie a mano: `curate_z_anatomy` (con FMA 5.1.0 y la TA2 de Z-Anatomy).                            |
| `z_anatomy_structures.json` | Las 997 estructuras que BodyParts3D 4.0 no tiene: tipo, capa, sistemas, regiones, nombres (español e inglés) y descripción.                                             | Nadie a mano: `curate_z_anatomy` a partir de las reglas y de los nombres.                          |
| `z_anatomy_names_es.json`   | Los 25 nombres en español que la TA2 de Z-Anatomy no trae (bolsas, cápsulas, nódulos linfáticos, cartílagos costales 8 a 10...).                                                | El equipo editorial, con la revisión académica; después, regenerar la curación.                    |
| `z_anatomy_model.json`      | Archivos GLB del activo «Cuerpo humano (Z-Anatomy)» (tamaños y sumas), las modificaciones y los nodos.                                                                         | Nadie a mano: `pnpm --filter @anatomy-lab/asset-tools generate:zanatomy`.                          |

## Cómo se regenera

Hacen falta una copia del repositorio oficial en la revisión fijada (con `Z-Anatomy.zip` y
`TA2.csv`), Blender 4.0.2 y el `fma.owl` verificado de FMA 5.1.0:

1. Extraer `Z-Anatomy/Startup.blend` de `Z-Anatomy.zip` y exportarlo, sin ejecutar sus scripts:
   `blender -b -Y --factory-startup Startup.blend --python
   tools/asset-pipeline/blender/export_z_anatomy.py -- <carpeta>`.
2. `python manage.py curate_z_anatomy --export <carpeta> --z-anatomy <repositorio> --fma
   <fma.owl>`: comprueba las sumas de todo lo que lee y escribe el inventario y la curación.
3. `pnpm --filter @anatomy-lab/asset-tools generate:zanatomy --source <carpeta>`: los tres GLB,
   `ATRIBUCION.txt` y `z_anatomy_model.json`.
4. `python manage.py extract_fma_relations --source <fma.owl>`: las relaciones de FMA, también
   entre las estructuras nuevas.

Orden de importación: esqueleto y cuerpo de BodyParts3D, `import_z_anatomy` y, al final,
`import_fma_relations`. Funciona también en otro orden: si un nervio de FMA ya existía sin modelo
3D, `import_z_anatomy` lo revisa y lo deja como lo habría creado.

## Qué entra y qué no

- **Entran** los sistemas anatómicos del modelo: esqueleto, articulaciones, músculos, sistema
  cardiovascular, órganos linfoides, nervios periféricos y órganos de los sentidos, y vísceras.
  Las curvas de Z-Anatomy (nervios y vasos) se convierten en tubos con su propio grosor.
- **No entran** (motivo en `z_anatomy_nodes.json`): las etiquetas, regiones de superficie, áreas
  de inserción y referencias; todo el sistema nervioso central, porque no se puede separar lo que
  procede de «Brainder» y «White matter» (sin licencia declarada); el oído interno («Anatomy of
  the Inner Ear», CC BY-NC-SA 4.0) y el riñón («Kidney», CC BY-NC 4.0), no comerciales; y 57
  objetos sin concepto de FMA ni término de TA2.
- **Sin anatomía femenina:** Z-Anatomy no la tiene.

## Qué es verificable y qué es propuesta

- **De las fuentes:** la geometría, el lado (sufijo `.l` o `.r` del objeto), el concepto de FMA
  5.1.0 cuyo nombre o sinónimo coincide con el del objeto (con las equivalencias explícitas de
  `apps/anatomy/zanatomy/inventory.py`: falanges, cartílagos costales, dientes, vértebras y partes
  del esternón), el nombre inglés (FMA o, sin concepto, el del objeto) y el español de la TA2 de
  Z-Anatomy (traducción de Carlos Torres Villar). De esa TA2 no se usan los términos latinos ni los
  códigos, cuya reutilización está por confirmar (PRV-0003): sin concepto de FMA, la estructura se
  identifica por el nombre del objeto.
- **Reglas del proyecto** (`apps/anatomy/zanatomy`): las del cuerpo de BodyParts3D para el grupo,
  el tipo, los sistemas y las regiones, con las regiones de los nervios por las colecciones
  topográficas de Z-Anatomy.
- **Propuesta con ayuda de IA, pendiente de revisión académica:** los 25 nombres de
  `z_anatomy_names_es.json`, los de los nervios que ya tenía el proyecto
  (`../fma/fma_structures_es.json`) y las descripciones de plantilla.

Las estructuras que ya existen (495 de BodyParts3D 4.0) no se modifican: se les añade el mapeo a
los nodos de este modelo.
