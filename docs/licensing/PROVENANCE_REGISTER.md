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

| ID       | Material                               | Autor o titular                                                                                | Fuente                                                                      | Licencia                                                                                                                                      | Restricciones                                                                                                   | Uso comercial                                              | Compartir igual | Versión o fecha                                    | Estado                                                                                                              |
| -------- | -------------------------------------- | ---------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- | --------------- | -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| PRV-0001 | Modelos de anatomía humana (Z-Anatomy) | Gauthier Kervyn, Marcin Zielinski y Lluís Vinent; modelo original BodyParts3D (Kousaku Okubo)  | <https://github.com/Z-Anatomy/Models-of-human-anatomy>                      | CC BY-SA 4.0 según `License.txt` (consultado el 9-12-2026)                                                                                    | Excluidos los componentes NC (oído interno, riñón) y los que no declaran licencia («Brainder», «White matter»)  | Por verificar tras elegir los archivos y la revisión legal | Sí (SA)         | Rama master, consultada el 9-12-2026               | `EN EVALUACIÓN`                                                                                                     |
| PRV-0002 | BodyParts3D                            | The Database Center for Life Science (DBCLS), Research Organization of Information and Systems | <https://dbarchive.biosciencedbc.jp/en/bodyparts3d/download.html>           | CC BY 4.0, según [lic.html](https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html) (actualizada el 27-02-2025), verificada el 13-12-2026 | Ninguna adicional; solo la Release 4.0 descargada de LATEST (los README antiguos declaraban CC BY-SA 2.1 Japón) | Sí, con atribución                                         | No              | Release 4.0 (19-06-2013), descargada el 13-12-2026 | `EN EVALUACIÓN` hasta que la apruebe un administrador del sistema (uso autorizado por el responsable el 13-12-2026) |
| PRV-0003 | Terminologia Anatomica (TA2)           | FIPAT (por verificar)                                                                          | Por registrar                                                               | Por confirmar                                                                                                                                 | Traducciones al español con derechos propios                                                                    | Por verificar                                              | Por verificar   | Por registrar                                      | `EN EVALUACIÓN`                                                                                                     |
| PRV-0004 | OpenStax Anatomy and Physiology 2e     | OpenStax, Rice University (J. Gordon Betts y otros)                                            | <https://openstax.org/books/anatomy-and-physiology-2e/pages/1-introduction> | **CC BY-NC-SA 4.0** (verificada el 14-12-2026; no CC BY 4.0, como se anotó al principio)                                                      | No comercial; prohíbe ingerir el libro en modelos de lenguaje o productos de IA generativa sin permiso escrito  | No                                                         | Sí (SA)         | 2e (20-04-2022)                                    | `EN EVALUACIÓN` · **no usar**                                                                                       |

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

La ficha PRV-0002 tiene completos todos los pasos: la aprobación la registra un administrador
del sistema (en la administración o con `import_bodyparts3d_skeleton --approver`).

## OpenStax Anatomy and Physiology 2e (14 de diciembre de 2026)

La licencia vigente, según los avisos de reutilización de cada página del libro (pie «© Jun 12,
2026 OpenStax»), es **CC BY-NC-SA 4.0**, y el libro «may not be used in the training of large
language models or otherwise be ingested into large language models or generative AI
offerings without OpenStax's prior written permission». Es incompatible con el uso comercial y
con el trabajo asistido por IA del proyecto: **no se usa**, ni siquiera para verificar citas. Se
borraron las copias descargadas sin leer su contenido anatómico.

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
