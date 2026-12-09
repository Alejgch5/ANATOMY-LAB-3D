# Guía editorial

Guía práctica para crear, revisar y publicar contenido anatómico con la herramienta
editorial de la Fase 2 (administración de Django, ADR 0011). El porqué del modelo está en
[ANATOMY_DATA_MODEL](../ANATOMY_DATA_MODEL.md).

> **Reglas de oro.** No se inventan datos ni nombres. Cada afirmación lleva una fuente
> verificable. Nada se publica sin la revisión de otra persona. La IA nunca es una fuente.
> No se copian textos ni figuras de obras protegidas: se redacta y se cita.

## 1. Acceso

- Dirección: `/admin/` del backend (en local, <http://localhost:8000/admin/>).
- Entran las cuentas con el rol **ANATOMY_EDITOR** o **SYSTEM_ADMIN**, que solo puede
  conceder un administrador del sistema (en _Cuentas → Usuarios_). No hace falta la marca
  «es staff».
- Los editores ven el contenido, las fuentes y los activos. Las cuentas y la auditoría solo
  las ven los administradores del sistema.

## 2. Antes de escribir: fuentes y procedencia

1. **Fuentes bibliográficas** (_Referencias → Fuentes bibliográficas_): crea cada libro,
   artículo o estándar con al menos un identificador (DOI, PMID, ISBN o URL). Sin él, la
   fuente no es verificable y no permite publicar.
2. **Material de terceros** (modelos, imágenes, textos, terminología): registra antes su
   procedencia (_Activos 3D y procedencia → Registro de procedencia_) con los 10 pasos de
   la sección 14. Solo un administrador del sistema puede aprobarla, y solo con todos los
   pasos completos.

## 3. Crear una estructura

1. _Anatomía → Estructuras anatómicas → Añadir_. Elige el **tipo**; la **capa 3D** se
   propone sola. Indica el **nivel de precisión** y escribe la **descripción en español**
   (la inglesa es opcional).
2. En la misma página:
   - **Nombres:** el preferido en español y en inglés (obligatorios), más sinónimos,
     epónimos, abreviaturas y términos en desuso, con su fuente terminológica. El latín se
     añadirá cuando se confirme la licencia de la terminología.
   - **Sistemas y regiones:** al menos un sistema; marca como máximo uno principal de cada.
   - **Jerarquía:** las estructuras de las que esta forma parte (`PART_OF`) o de las que es
     un tipo (`IS_A`). Se rechazan los ciclos.
   - **Identificadores externos:** códigos TA2 o FMA, si se conocen.
3. Pulsa **Grabar y continuar editando**. Aparecen entonces:
   - el **detalle del tipo** (acción del músculo, trayecto del nervio, clase de la
     articulación...);
   - los **accidentes** (nombre en español e inglés);
   - las **variantes**;
   - las **citas**: al menos una. Una cita puede concretar el accidente o la variante que
     respalda y el dato concreto («acción», «trayecto») con su página o figura.

El código (`AL-000001`) se asigna solo y no cambia nunca.

## 4. Crear una relación

_Anatomía → Relaciones anatómicas → Añadir_:

- **Origen, tipo y destino.** Cada relación se guarda en un solo sentido: por ejemplo,
  «nervio → `INNERVATES` → músculo». La ficha del músculo mostrará «inervado por».
- **Calificador** cuando lo admite el tipo: fibras motoras o sensitivas en `INNERVATES`,
  drenaje venoso o linfático en `DRAINS_TO`.
- **Precisión:** el accidente de cada extremo (p. ej., dónde se inserta), una región y una
  nota de contexto («a nivel de...»).
- **Citas:** al menos una.
- Las relaciones simétricas (`ARTICULATES_WITH`, `ADJACENT_TO`, `ANASTOMOSES_WITH`) se
  guardan una sola vez, en el orden que decide el sistema.

Una relación solo es visible para los estudiantes cuando ella y sus dos estructuras están
publicadas.

## 5. Revisar y publicar

| Paso              | Quién            | Botón                                         |
| ----------------- | ---------------- | --------------------------------------------- |
| Enviar a revisión | Autor            | **Enviar a revisión** (valida los requisitos) |
| Pedir cambios     | Otra persona     | **Solicitar cambios** (nota obligatoria)      |
| Retirar el envío  | Autor            | **Volver a borrador**                         |
| Verificar         | Otra persona     | **Verificar**                                 |
| Publicar          | Cualquier editor | **Publicar** (crea la versión e instantánea)  |

Los botones aparecen arriba a la derecha de cada ficha, solo cuando la acción es posible
para ti. Si falta algo, el sistema lo explica y no cambia el estado. Mientras la unidad no
está en borrador, sus campos se muestran en modo lectura.

**Revisión académica (ADR 0025):** en el contenido real, el paso **Verificar** lo hace el
revisor académico, un médico anatomista o docente de Anatomía Humana. Mientras no esté
identificado, no se publica contenido real. Ningún contenido generado o asistido por IA se
considera validado sin su revisión. El [registro de revisión académica](ACADEMIC_REVIEW.md)
recoge qué falta por revisar y el historial de revisiones.

## 6. Corregir lo publicado

Pulsa **Iniciar una revisión**: la copia de trabajo vuelve a borrador y los estudiantes
siguen viendo la versión publicada. Corrige, envía, verifica y publica de nuevo: se crea la
versión siguiente. El historial completo está en _Versiones del contenido_.

## 7. Retirar y borrar

- **Retirar** (nota obligatoria) deja de mostrar la unidad a los estudiantes y conserva su
  historial. **Reactivar** la devuelve a borrador.
- Solo se **borran** los borradores que nunca se publicaron.

## 8. Activos 3D

1. Con la procedencia aprobada, crea el activo (_Activos 3D_) y sus archivos: nivel de
   detalle, formato y clave en el almacenamiento.
2. **Aprobar el activo** exige que su procedencia esté aprobada y permita el uso comercial y
   la redistribución, y que tenga al menos un archivo. Para aprobar la procedencia hay que
   registrar, entre otros datos, las modificaciones (o que no las hay) y los permisos de
   redistribución (ADR 0026).
3. En _Correspondencias de nodos_, asigna cada nodo del modelo a su estructura y su lado
   (izquierdo, derecho, línea media). Revisa y usa la acción **Verificar las
   correspondencias seleccionadas**. Si cambias el nodo, la estructura o el lado, la
   verificación se pierde.
4. El visor solo usará nodos verificados de estructuras publicadas.

## 9. Reportes de errores

Los usuarios reportan errores del contenido publicado. En _Reportes de contenido_ cambia el
estado (en revisión, resuelto, rechazado) y escribe la resolución; se registra quién lo
resolvió. Para corregir el contenido, sigue la sección 6.

## 10. Entorno de desarrollo

`docker compose exec backend python manage.py seed_fictitious_content` crea:

- tres cuentas de prueba (dos editores y un administrador del sistema), cuyas contraseñas
  muestra en pantalla;
- una red de contenido **ficticio** publicada.

Con `--reset` la vuelve a crear. En producción no funciona.
