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

| ID       | Material                               | Autor o titular                                                                                                                           | Fuente                                                                      | Licencia                                                                                                                                      | Restricciones                                                                                                   | Uso comercial                                              | Compartir igual | Versión o fecha                                                      | Estado                                                                                                              |
| -------- | -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- | --------------- | -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| PRV-0001 | Modelos de anatomía humana (Z-Anatomy) | Gauthier Kervyn, Marcin Zielinski y Lluís Vinent; modelo original BodyParts3D (Kousaku Okubo)                                             | <https://github.com/Z-Anatomy/Models-of-human-anatomy>                      | CC BY-SA 4.0 según `License.txt` (consultado el 9-12-2026)                                                                                    | Excluidos los componentes NC (oído interno, riñón) y los que no declaran licencia («Brainder», «White matter»)  | Por verificar tras elegir los archivos y la revisión legal | Sí (SA)         | Rama master, consultada el 9-12-2026                                 | `EN EVALUACIÓN`                                                                                                     |
| PRV-0002 | BodyParts3D                            | The Database Center for Life Science (DBCLS), Research Organization of Information and Systems                                            | <https://dbarchive.biosciencedbc.jp/en/bodyparts3d/download.html>           | CC BY 4.0, según [lic.html](https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html) (actualizada el 27-02-2025), verificada el 13-12-2026 | Ninguna adicional; solo la Release 4.0 descargada de LATEST (los README antiguos declaraban CC BY-SA 2.1 Japón) | Sí, con atribución                                         | No              | Release 4.0 (19-06-2013), descargada el 13-12-2026                   | `EN EVALUACIÓN` hasta que la apruebe un administrador del sistema (uso autorizado por el responsable el 13-12-2026) |
| PRV-0003 | Terminologia Anatomica (TA2)           | FIPAT (por verificar)                                                                                                                     | Por registrar                                                               | Por confirmar                                                                                                                                 | Traducciones al español con derechos propios                                                                    | Por verificar                                              | Por verificar   | Por registrar                                                        | `EN EVALUACIÓN`                                                                                                     |
| PRV-0004 | OpenStax Anatomy and Physiology 2e     | OpenStax, Rice University (J. Gordon Betts y otros)                                                                                       | <https://openstax.org/books/anatomy-and-physiology-2e/pages/1-introduction> | **CC BY-NC-SA 4.0** (verificada el 14-12-2026; no CC BY 4.0, como se anotó al principio)                                                      | No comercial; prohíbe ingerir el libro en modelos de lenguaje o productos de IA generativa sin permiso escrito  | No                                                         | Sí (SA)         | 2e (20-04-2022)                                                      | `EN EVALUACIÓN` · **no usar**                                                                                       |
| PRV-0005 | Foundational Model of Anatomy (FMA)    | Structural Informatics Group, University of Washington (creador: Cornelius Rosse; autor principal y curador: Jose Leonardo V. Mejino Jr.) | <http://sig.biostr.washington.edu/share/downloads/fma/release/latest/>      | CC BY 4.0, según el archivo `LICENSE` de la versión (texto íntegro), verificada el 15-12-2026                                                 | Ninguna adicional; no se usan sus equivalencias latinas de TA (PRV-0003)                                        | Sí, con atribución                                         | No              | 5.1.0 (`fma.owl`, archivos del 22-05-2026), descargada el 15-12-2026 | `EN EVALUACIÓN` hasta que la apruebe un administrador del sistema (uso decidido por el responsable el 15-12-2026)   |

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
