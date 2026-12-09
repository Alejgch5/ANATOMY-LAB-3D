# Registro de procedencia y licencias

> Copia legible del registro central (sección 14 del documento maestro) al cierre de la
> Fase 4: sin cambios respecto a la Fase 2 (las Fases 3 y 4 no incorporaron material de
> terceros). **La fuente de verdad es la tabla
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

| ID       | Material                               | Autor o titular                           | Fuente                                                            | Licencia                                                    | Restricciones                                                                      | Uso comercial              | Compartir igual | Versión o fecha | Estado          |
| -------- | -------------------------------------- | ----------------------------------------- | ----------------------------------------------------------------- | ----------------------------------------------------------- | ---------------------------------------------------------------------------------- | -------------------------- | --------------- | --------------- | --------------- |
| PRV-0001 | Modelos de anatomía humana (Z-Anatomy) | Por verificar                             | <https://github.com/Z-Anatomy/Models-of-human-anatomy>            | CC BY-SA 4.0 en su mayor parte (preliminar)                 | Partes con condiciones distintas, incluidas NC (por verificar archivo por archivo) | Por verificar              | Sí (SA)         | Por registrar   | `EN EVALUACIÓN` |
| PRV-0002 | BodyParts3D                            | DBCLS (por verificar)                     | <https://dbarchive.biosciencedbc.jp/en/bodyparts3d/download.html> | CC BY-SA 2.1 JP (preliminar, no verificado de primera mano) | Por verificar                                                                      | Por verificar              | Sí (SA)         | Por registrar   | `EN EVALUACIÓN` |
| PRV-0003 | Terminologia Anatomica (TA2)           | FIPAT (por verificar)                     | Por registrar                                                     | Por confirmar                                               | Traducciones al español con derechos propios                                       | Por verificar              | Por verificar   | Por registrar   | `EN EVALUACIÓN` |
| PRV-0004 | OpenStax Anatomy and Physiology        | OpenStax, Rice University (por verificar) | <https://openstax.org/>                                           | CC BY 4.0 (libros)                                          | Figuras de terceros con otras licencias                                            | Sí, con atribución (CC BY) | No              | Por registrar   | `EN EVALUACIÓN` |

El modelo geométrico **ficticio** de desarrollo no figura aquí porque no es material de
terceros: lo genera el propio proyecto (`tools/asset-pipeline`, ADR 0020). En los datos de
desarrollo lo acompaña un registro de procedencia ficticio, marcado `is_fictitious`, que
producción no permite aprobar.

## Ficha de incorporación

Cada entrada aprobada tendrá una ficha con:

1. Autor.
2. Fuente (URL y fecha de descarga).
3. Texto y versión de la licencia, con enlace.
4. Restricciones.
5. Atribución exacta que se mostrará.
6. Modificaciones realizadas (y dónde se publican si la licencia es SA).
7. Uso comercial permitido (sí o no, con justificación).
8. Obligación de compartir igual.
9. Versión o fecha del material y suma de comprobación de los archivos.
10. Aprobación (persona, fecha y, si procede, informe legal).
