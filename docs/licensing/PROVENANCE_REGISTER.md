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

| ID       | Material                               | Autor o titular                                                                               | Fuente                                                            | Licencia                                                                                                            | Restricciones                                                                                                  | Uso comercial                                              | Compartir igual | Versión o fecha                      | Estado          |
| -------- | -------------------------------------- | --------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- | --------------- | ------------------------------------ | --------------- |
| PRV-0001 | Modelos de anatomía humana (Z-Anatomy) | Gauthier Kervyn, Marcin Zielinski y Lluís Vinent; modelo original BodyParts3D (Kousaku Okubo) | <https://github.com/Z-Anatomy/Models-of-human-anatomy>            | CC BY-SA 4.0 según `License.txt` (consultado el 9-12-2026)                                                          | Excluidos los componentes NC (oído interno, riñón) y los que no declaran licencia («Brainder», «White matter») | Por verificar tras elegir los archivos y la revisión legal | Sí (SA)         | Rama master, consultada el 9-12-2026 | `EN EVALUACIÓN` |
| PRV-0002 | BodyParts3D                            | DBCLS, según la atribución de Z-Anatomy (por verificar)                                       | <https://dbarchive.biosciencedbc.jp/en/bodyparts3d/download.html> | **Por verificar** en la fuente oficial: indicios de CC BY 4.0 vigente y de CC BY-SA 2.1 Japón en versiones antiguas | Dominio no accesible desde el entorno de desarrollo: lo verifica una persona                                   | Por verificar                                              | Por verificar   | Por registrar                        | `EN EVALUACIÓN` |
| PRV-0003 | Terminologia Anatomica (TA2)           | FIPAT (por verificar)                                                                         | Por registrar                                                     | Por confirmar                                                                                                       | Traducciones al español con derechos propios                                                                   | Por verificar                                              | Por verificar   | Por registrar                        | `EN EVALUACIÓN` |
| PRV-0004 | OpenStax Anatomy and Physiology        | OpenStax, Rice University (por verificar)                                                     | <https://openstax.org/>                                           | CC BY 4.0 (libros)                                                                                                  | Figuras de terceros con otras licencias                                                                        | Sí, con atribución (CC BY)                                 | No              | Por registrar                        | `EN EVALUACIÓN` |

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
