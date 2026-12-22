# Registro de procedencia y licencias

> Copia legible del registro central (sección 14 del documento maestro), actualizada el 9 de
> diciembre de 2026 con la evaluación de las fuentes 3D iniciales (migración
> `assets.0004`). No se ha incorporado ningún material de terceros. **La fuente de verdad es la tabla
> `provenance_records`** de la base de datos; este documento se actualiza al cerrar cada fase.
>
> Registro central exigido por la sección 14 del documento maestro. Recoge **todo**
> material de terceros (modelos 3D, imágenes, textos, terminología) antes de incorporarlo.
> Las dependencias de software se controlan con los archivos de bloqueo y se resumen en
> [LICENSING](../LICENSING.md#dependencias-de-software).

## Estados

| Estado          | Significado                                          |
| --------------- | ---------------------------------------------------- |
| `EN EVALUACIÓN` | Se está revisando; **no se ha incorporado nada**     |
| `APROBADO`      | Pasos 1-10 completos y aprobados; puede incorporarse |
| `RECHAZADO`     | No se incorporará (motivo indicado)                  |
| `RETIRADO`      | Se incorporó y se ha retirado (motivo y fecha)       |

## Registro

| ID       | Material                                                         | Autor o titular                                                                                                                           | Fuente                                                                      | Licencia                                                                                                                                                              | Restricciones                                                                                                                                                                                                                              | Uso comercial                                                                                             | Compartir igual | Versión o fecha                                                                     | Estado                                                                                                              |
| -------- | ---------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------- | --------------- | ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| PRV-0001 | Modelos de anatomía humana (Z-Anatomy)                           | Gauthier Kervyn, Marcin Zielinski y Lluís Vinent; modelo original BodyParts3D (Kousaku Okubo)                                             | <https://github.com/Z-Anatomy/Models-of-human-anatomy>                      | CC BY-SA 4.0 para lo publicado antes de 2027 y CC BY-NC-SA 4.0 desde 2027, según Z-LICENSE (documento de referencia que cita `License.txt`; consultado el 15-12-2026) | Según Z-LICENSE, integrar el modelo en una aplicación obliga a compartir el modelo modificado y el código de la aplicación; excluidos los componentes NC (oído interno, riñón) y los que no declaran licencia («Brainder», «White matter») | Sí, con CC BY-SA 4.0; según el licenciante, también el código de la aplicación al distribuirla (ADR 0038) | Sí (SA)         | Commit `9a4ec0a5` (14-12-2026); `Startup.blend` de Blender 3.5, fechado el 2-5-2023 | `AUTORIZADO` para uso académico el 15-12-2026 (ADR 0038); se aprueba en el sistema al importar                      |
| PRV-0002 | BodyParts3D                                                      | The Database Center for Life Science (DBCLS), Research Organization of Information and Systems                                            | <https://dbarchive.biosciencedbc.jp/en/bodyparts3d/download.html>           | CC BY 4.0, según [lic.html](https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html) (actualizada el 27-02-2025), verificada el 13-12-2026                         | Ninguna adicional; solo la Release 4.0 descargada de LATEST (los README antiguos declaraban CC BY-SA 2.1 Japón)                                                                                                                            | Sí, con atribución                                                                                        | No              | Release 4.0 (19-06-2013), descargada el 13-12-2026                                  | `EN EVALUACIÓN` hasta que la apruebe un administrador del sistema (uso autorizado por el responsable el 13-12-2026) |
| PRV-0003 | Terminologia Anatomica (TA2)                                     | FIPAT (por verificar)                                                                                                                     | Por registrar                                                               | Por confirmar                                                                                                                                                         | Traducciones al español con derechos propios                                                                                                                                                                                               | Por verificar                                                                                             | Por verificar   | Por registrar                                                                       | `EN EVALUACIÓN`                                                                                                     |
| PRV-0004 | OpenStax Anatomy and Physiology 2e                               | OpenStax, Rice University (J. Gordon Betts y otros)                                                                                       | <https://openstax.org/books/anatomy-and-physiology-2e/pages/1-introduction> | **CC BY-NC-SA 4.0** (verificada el 14-12-2026; no CC BY 4.0, como se anotó al principio)                                                                              | No comercial; prohíbe ingerir el libro en modelos de lenguaje o productos de IA generativa sin permiso escrito                                                                                                                             | No                                                                                                        | Sí (SA)         | 2e (20-04-2022)                                                                     | `EN EVALUACIÓN` · **no usar**                                                                                       |
| PRV-0005 | Foundational Model of Anatomy (FMA)                              | Structural Informatics Group, University of Washington (creador: Cornelius Rosse; autor principal y curador: Jose Leonardo V. Mejino Jr.) | <http://sig.biostr.washington.edu/share/downloads/fma/release/latest/>      | CC BY 4.0, según el archivo `LICENSE` de la versión (texto íntegro), verificada el 15-12-2026                                                                         | Ninguna adicional; no se usan sus equivalencias latinas de TA (PRV-0003)                                                                                                                                                                   | Sí, con atribución                                                                                        | No              | 5.1.0 (`fma.owl`, archivos del 22-05-2026), descargada el 15-12-2026                | `EN EVALUACIÓN` hasta que la apruebe un administrador del sistema (uso decidido por el responsable el 15-12-2026)   |
| PRV-0006 | Human Reference Atlas: 3D Reference Organ Set for United, Female | Kristen Browne y Heidi Schlehlein, Human Reference Atlas (HuBMAP); financiación: NIH                                                      | <https://lod.humanatlas.io/ref-organ/united-female/v1.10>                   | CC BY 4.0, según la ficha JSON-LD de la versión y su `graph.json`, verificada el 16-12-2026                                                                           | Ninguna adicional a la atribución; no se usan la placenta ni el nódulo linfático de ratón                                                                                                                                                  | Sí, con atribución                                                                                        | No              | v1.10 (10-12-2026), descargada el 16-12-2026                                        | `EN EVALUACIÓN` hasta que la apruebe un administrador del sistema (uso decidido por el responsable el 16-12-2026)   |

El modelo geométrico **ficticio** de desarrollo y su esquema PNG (Fase 5) no figuran aquí
porque no son material de terceros: los genera el propio proyecto (`tools/asset-pipeline`,
ADR 0020). En los datos de
desarrollo lo acompaña un registro de procedencia ficticio, marcado `is_fictitious`, que
producción no permite aprobar.

## Evaluación de las fuentes 3D iniciales (9 de diciembre de 2026)

Decisión del responsable: investigar Z-Anatomy y BodyParts3D como fuentes iniciales
([ADR 0026](../decisions/0026-fuentes-de-activos-3d-y-preparacion-con-blender.md), con las citas
literales).

- **Z-Anatomy (PRV-0001):** el README y `License.txt` del repositorio oficial declaran
  CC BY-SA 4.0 para todo su contenido y exigen la atribución «BodyParts3D - The Database Center
  for Life Science - CC-BY-SA 2.1 Japan» y «Z-Anatomy - The libre 3D atlas of anatomy -
  CC-BY-SA 4.0». El mismo archivo enumera componentes con otras licencias:
  - «Anatomy of the Inner Ear» (CC BY-NC-SA 4.0) y «Kidney» (CC BY-NC 4.0), no comerciales:
    excluidos;
  - «Brainder» y «White matter», sin licencia declarada: excluidos;
  - «Cranial Nerves and Foramina» (CC BY 4.0).
- **BodyParts3D (PRV-0002):** su página de licencia no se pudo consultar desde el entorno de
  desarrollo (el proxy rechaza el dominio). Los indicios son:
  - el resumen de un buscador da CC BY 4.0 como licencia vigente, en una página actualizada el
    27-02-2025;
  - los README archivados de 2010-2011 declaran CC BY-SA 2.1 Japón.

  No consta desde qué versión rige cada una. **Pendiente** de que una persona la consulte en
  <https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html>.

## Verificación de BodyParts3D (13 de diciembre de 2026)

Con el dominio permitido en el entorno, se consultaron de primera mano `lic.html`,
`download.html` y `README_e.html`:

- **Licencia:** CC BY 4.0 (página actualizada el 27-02-2025). Atribución exigida:
  «BodyParts3D, © The Database Center for Life Science licensed under CC Attribution 4.0
  International».
- **Versión:** Release 4.0 (19-06-2013). Archivos usados, con su tamaño y su SHA-256, en
  `apps/backend/apps/anatomy/data/bodyparts3d/skeleton_model.json`; el ZIP de mallas es
  `isa_BP3D_4.0_obj_99.zip` (SHA-256 `ac7d9ab0…504793`).
- **Literatura:** Mitsuhashi N, Fujieda K, Tamura T, Kawamoto S, Takagi T, Okubo K.
  BodyParts3D: 3D structure database for anatomical concepts. Nucleic Acids Res. 2008, PMID 18835852.
- **Modificaciones** (esqueleto): conversión a GLB con un nodo por archivo, cambio de ejes y
  unidades, tres niveles de detalle, compresión Draco, materiales propios y exclusión de un
  duplicado exacto (ADR 0033).
- **Decisión del responsable (13-12-2026):** usar los datos CC BY 4.0 con atribución, sin
  suponer que los archivos antiguos tienen la misma licencia.

- **Modificaciones** (cuerpo completo, 15-12-2026; ADR 0037): las 2229 mallas que no duplican a
  otra, con la misma conversión, tres niveles, Draco y materiales por grupo anatómico; se
  excluyen además FJ2013, FJ2386, FJ2394 y FJ2769, duplicados exactos de otro archivo del mismo
  concepto (migración `assets` 0008).

La ficha PRV-0002 tiene completos todos los pasos: la aprobación la registra un administrador
del sistema (en la administración o con `import_bodyparts3d_skeleton --approver` o
`import_bodyparts3d_body --approver`).

## OpenStax Anatomy and Physiology 2e (14 de diciembre de 2026)

La licencia vigente, según los avisos de reutilización de cada página del libro (pie «© Jun 12,
2026 OpenStax»), es **CC BY-NC-SA 4.0**, y el libro «may not be used in the training of large
language models or otherwise be ingested into large language models or generative AI
offerings without OpenStax's prior written permission». Es incompatible con el uso comercial y
con el trabajo asistido por IA del proyecto: **no se usa**, ni siquiera para verificar citas. Se
borraron las copias descargadas sin leer su contenido anatómico.

## Verificación de FMA (15 de diciembre de 2026)

El responsable decidió el 15-12-2026 usar FMA como fuente de las relaciones (ADR 0036). Con el
servidor oficial permitido en el entorno (`sig.biostr.washington.edu`, solo HTTP), se
consultaron de primera mano los archivos del directorio de la versión:

- **Licencia:** `LICENSE` es el texto íntegro de Creative Commons Attribution 4.0
  International (SHA-256 `7e7170e3cebf88a9f60c7b8421418323c09304da1af4d5e90f4da1dc1c8a2661`);
  `README.md` declara «The FMA is open source». No hay texto de atribución impuesto: se usa
  «Foundational Model of Anatomy (FMA) 5.1.0, Structural Informatics Group, University of
  Washington (creador: Cornelius Rosse; autor principal y curador: Jose Leonardo V. Mejino
  Jr.), con licencia CC BY 4.0», con los nombres de la cabecera de la ontología.
- **Versión:** 5.1.0 (`Version.txt` y `owl:versionInfo`; `owl:versionIRI`
  `http://purl.org/sig/ont/fma_5.1.0.owl`). `archive_metadata.json`: repositorio uw-sig/FMA,
  etiqueta 5.1.0, commit `c6f70808ba2859b88cb0b8362c34fa9017c6f96a`, sincronizado el
  22-05-2026. `fma.owl`: 208 047 132 bytes, SHA-256
  `beb3dc47979ad5434ef70fd02af4307f147f2023f7d8c2c57103b995191194c3`.
- **Fuentes secundarias contradictorias,** descartadas a favor del archivo oficial: el registro
  de OBO Foundry marca FMA como inactiva con licencia «CUSTOM» (y antes, CC BY 3.0 para un
  subconjunto); Bioregistry indica CC BY 4.0; BioPortal lista la 5.1.0 sin licencia clara.
- **Literatura:** Rosse C, Mejino JLV Jr. A reference ontology for biomedical informatics: the
  Foundational Model of Anatomy. J Biomed Inform. 2003;36(6):478-500. DOI
  10.1016/j.jbi.2003.11.007.
- **Modificaciones:** extracción de las relaciones usadas entre las estructuras del proyecto
  (articulaciones, origen, inserción, uniones, inervación, irrigación, ramas, drenaje y
  continuidad), con las reglas de correspondencia del ADR 0036 y las aserciones originales y el
  camino recorrido conservados (`apps/anatomy/data/fma/fma_relations.json`); nervios con nombre
  publicados como estructuras sin modelo 3D; nombres ingleses de las estructuras del cuerpo
  completo (ADR 0037).

La ficha PRV-0005 (migración `assets` 0007) tiene completos todos los pasos: la aprobación la
registra un administrador del sistema (en la administración o con
`import_fma_relations --approver`).

## Verificación de Z-Anatomy (15 de diciembre de 2026)

El responsable pidió cubrir la anatomía que BodyParts3D 4.0 no tiene. Se leyó el repositorio
oficial `Z-Anatomy/models-of-human-anatomy` (commit `9a4ec0a5c449c1594404eb8cf37634cb29e43379`,
del 14-12-2026) y el documento de licencia al que remite.

- **`License.txt` cambió** desde la evaluación del 9-12-2026 (SHA-256
  `3998b96450a96fd7557240acf5946486623a48c08b4fb116db9c148518208085`). Ya no contiene la
  licencia: «Licensing terms, authorship and credits for all Z-Anatomy repositories (human model,
  animal models, application) are maintained in a single reference document: Z-LICENSE», un
  documento de Google Docs (`1peWW_7IiVgTTAwcI_auv38YSJ6qGWRuTMxzzhkRpXIk`). El `Readme.md` sigue
  declarando CC BY-SA 4.0.
- **Z-LICENSE** (vista pública, consultada el 15-12-2026; SHA-256 del texto extraído
  `520f0f746554c43e8e52cb7048dc699f2efb9c79f8161a9f7b96da788bc6c3eb`) dice, literalmente:
  - «All the code and content shared by 'Z-Anatomy' is under CC-BY-SA 4.0 (Before 2027) or
    CC-BY-NC-SA 4.0 license (From 2027).»
  - «For the models and code shared from 2027, you may not use the material for commercial
    purposes.»
  - «ShareAlike: Derivative works must be shared under CC-BY-SA 4.0.»
  - «(FAQ: Yes, the integration of (a part of) the model inside an app made to read it requires
    sharing the modified model and the code of this app. Exported pictures and videos are also
    derivative works).»
  - Atribuciones del modelo humano: «"BodyParts3D" – The Database Center for Life Science –
    CC-BY 4.0» y «"Z-Anatomy" – CC-BY-SA 4.0»; modelos de referencia: «Brainder» y «White
    matter» (sin licencia), «Cranial Nerves and Foramina» (CC BY 4.0), «Anatomy of the Inner Ear»
    (CC BY-NC-SA 4.0) y «Kidney» (CC BY-NC 4.0).
- **Contenido:** `Z-Anatomy.zip` (SHA-256
  `e029688545627bd0214b269e1063143abb580aad72b2c2445d6d8a9a0d9da736`) contiene `Startup.blend`
  (Blender 3.5, 306 MB, del 2-5-2023; SHA-256
  `9f08a17ea0115fed80b2a73ecdf0a1bc2ab2f6956f37c593ce23d513ea35afcd`). Sus nombres de objeto
  incluyen músculos que BodyParts3D 4.0 no tiene (dorsal ancho, recto del abdomen, masetero,
  temporal) y unos 258 objetos de nervios periféricos (por ejemplo, el nervio mediano y sus
  ramas). No tiene anatomía femenina: su lista de tareas la prevé a medio plazo.

**Consecuencia:** la autorización del 13-12-2026 («respetando sus licencias») se dio con
CC BY-SA 4.0 sobre los modelos. Según la interpretación del propio licenciante, usarlos en ANATOMY
LAB 3D obligaría además a publicar el código de la aplicación con CC BY-SA 4.0, y lo publicado
desde 2027 ya no admite el uso comercial. Es una decisión nueva del responsable (y de la revisión
legal), así que **la incorporación se detiene** sin copiar ni preparar nada de Z-Anatomy en el
repositorio.

**Decisión del responsable (15-12-2026):** «agrégala igual no vamos hacer distribucion comercial
ahora es meramente academico lo que necesito es ya la anatomia». Se incorpora para uso académico,
con las condiciones y consecuencias del [ADR 0038](../decisions/0038-z-anatomy-para-la-anatomia-que-falta.md).

**Incorporación (15-12-2026):** «Cuerpo humano (Z-Anatomy)» v1.0.0, generado con
`tools/asset-pipeline/blender/export_z_anatomy.py` (Blender 4.0.2, sin ejecutar los scripts del
archivo), `curate_z_anatomy` y `generate:zanatomy`: 2583 objetos de los sistemas anatómicos (1353
fuera: etiquetas, regiones, inserciones, referencias, sistema nervioso central, oído interno,
riñón y objetos sin correspondencia), 997 estructuras nuevas y 495 de BodyParts3D mapeadas también
a él. Las modificaciones constan en la ficha (migración `assets` 0009) y en `ATRIBUCION.txt` junto
a los GLB. De la TA2 de Z-Anatomy solo se usa la traducción española (contenido de Z-Anatomy con
CC BY-SA 4.0); no sus términos latinos ni sus códigos, cuya reutilización sigue por confirmar
(PRV-0003).

## Verificación del Human Reference Atlas (16 de diciembre de 2026)

El responsable pidió el 16-12-2026: «agrega la anatomía femenina con el Human Reference Atlas».
Se leyó de primera mano la ficha de datos enlazados del conjunto
(<https://lod.humanatlas.io/ref-organ/united-female/v1.10>, JSON-LD) y su `graph.json`:

- **Material:** «3D Reference Organ Set for United, Female», versión **v1.10** del 10-12-2026,
  publicado por HuBMAP con `hra-do-processor` 0.10.0; autoras Kristen Browne (ORCID
  0000-0003-4066-7531) y Heidi Schlehlein (ORCID 0000-0002-3333-5646); financiación del NIH; DOI
  10.48539/HBM637.DWBM.744. Basado en el Visible Human Dataset de la National Library of Medicine
  (Spitzer y Whitlock, Anat Rec 1998).
- **Licencia:** `https://creativecommons.org/licenses/by/4.0/` en la ficha y en `graph.json`
  (CC BY 4.0: uso comercial y redistribución con atribución, sin compartir igual).
- **Archivos** (CDN del HRA): `assets/3d-vh-f-united.glb` (374 505 632 bytes, SHA-256
  `95f0c3d2f918582608692ca1139e8bdb18c147a16470e9ee9af8b276bd77c422`), `assets/crosswalk.csv`
  (SHA-256 `2a367d3ad8c1cf1b083c884aed7d99fb3b504d482e1e49570ecdb4f03c84d55f`) y `graph.json`
  (SHA-256 `5fad530735e4f0cb28ed6694ba143661f69d1c4b68163bc7be5ed63960af7724`).
- **Componentes con otro origen** (ficha de cada órgano de referencia, todas CC BY 4.0): el
  cerebro («3D Reference Organ for Brain, Female» v1.4) se creó con datos del atlas de referencia
  del cerebro humano del Allen Institute (Ding et al. 2016), reflejados y ajustados al Visible
  Human, y su ficha declara la licencia CC BY 4.0 desde la versión 1.3; la mama es un modelo
  esculpido por Heidi Schlehlein con referencia a atlas de anatomía; la placenta a término es un
  modelo esculpido informado por resonancia magnética, que el conjunto coloca fuera del cuerpo; el
  nódulo linfático se elaboró con datos de ratón (Li, Germain y Gerner, PNAS 2017). **No se usan**
  la placenta ni el nódulo linfático.
- **Uberon:** la correspondencia usa la copia de Uberon v20261105 que publica el propio HRA
  (<https://lod.humanatlas.io/vocab/uberon/v20261105>, CC BY 4.0; `graph.nt`, SHA-256
  `b141d1d5c009c74ba590381ea9556696afa26d95bb6aed23acb3a4f229a549a0`): solo sus referencias
  cruzadas a FMA, sus etiquetas y sus sinónimos exactos.

**Incorporación (16-12-2026):** «Cuerpo femenino (Human Reference Atlas)» v1.0.0, generado con
`curate_hra` y `generate:hra` ([ADR 0039](../decisions/0039-human-reference-atlas-para-la-anatomia-femenina.md)):
832 mallas mapeadas a 523 estructuras (315 nuevas y 208 de BodyParts3D y Z-Anatomy), 95 de
contexto sin identidad y 29 fuera. La ficha (migración `assets` 0010; PRV-0006 en una base de datos
nueva) registra la atribución, las modificaciones y lo que no se usa; `ATRIBUCION.txt` acompaña a
los GLB.

## Ficha de incorporación

Cada entrada aprobada tendrá una ficha con:

1. Autor.
2. Fuente (URL y fecha de descarga).
3. Texto y versión de la licencia, con enlace.
4. Restricciones.
5. Atribución exacta que se mostrará.
6. Modificaciones realizadas, con la versión de Blender y las operaciones aplicadas (y dónde
   se publican si la licencia es SA). Si no hay modificaciones, se indica.
7. Uso comercial permitido (sí o no, con justificación).
8. Obligación de compartir igual y **permisos de redistribución** (obligatorios desde el
   9-12-2026).
9. Versión o fecha del material y suma de comprobación de los archivos.
10. Aprobación (persona, fecha y, si procede, informe legal).
