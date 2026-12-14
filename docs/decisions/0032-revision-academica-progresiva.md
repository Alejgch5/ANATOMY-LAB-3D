# 0032. Revisión académica progresiva con rol propio de revisor

- Estado: Aceptada (decisión del responsable del proyecto del 13-12-2026)
- Fecha: 2026-12-14

## Problema

El [ADR 0025](0025-proceso-de-revision-academica.md) fijó que ningún contenido generado con
ayuda de IA se considera validado sin un revisor académico, y dejó como propuesta que el sistema
lo impusiera con un rol propio. El 13-12-2026 el responsable autorizó ese rol: debe revisar
nomenclatura, localización, morfología, relaciones, origen, inserción, irrigación, inervación y
función; registrar observaciones y correcciones; aprobar o devolver para corrección; mostrar el
historial; y dejar la trazabilidad de quién revisó y qué cambió. Además, la revisión debe ser
**progresiva y no bloquear** el desarrollo ni la integración de modelos 3D.

## Alternativas

1. **El revisor verifica en el flujo editorial** (como proponía el ADR 0025): nada real se
   publica sin él. Bloquea la integración de modelos mientras no haya revisor, en contra de la
   decisión del 13-12-2026.
2. **Revisión académica paralela a la publicación:** el contenido real se publica por el flujo
   de cuatro ojos y queda «pendiente de revisión académica», a la vista; el revisor lo aprueba o
   lo devuelve después, versión a versión.
3. **Sin estado visible:** revisiones solo internas. El estudiante no sabría qué está validado.

## Decisión

Opción 2:

- **Rol `ACADEMIC_REVIEWER`** y perfil del revisor con su titulación, centro y especialidad
  (`academic_reviewer_profiles`), que exige el ADR 0025. Solo revisa quien tiene ambos.
- **Historial inmutable** (`academic_reviews`): cada fila es la revisión de una versión
  publicada concreta, con revisor, fecha, aspectos revisados (los nueve de la decisión, más
  correlación clínica, adecuación didáctica, modelo 3D y otros), decisión (aprobar, devolver
  para corrección u observación sin decisión), observaciones y correcciones propuestas. Nadie
  la edita ni la borra; también queda en `audit_logs`. Devolver u observar exige escribir las
  observaciones (restricción en la base de datos) y devolver, indicar los aspectos.
- **Estado por versión** en los modelos de lectura publicados (`academic_status`):
  pendiente, aprobada, devuelta para corrección o no aplicable (datos ficticios). Publicar una
  versión nueva la deja pendiente otra vez; una observación sin decisión no cambia el estado.
- **Independencia:** quien envió o verificó una versión no puede hacer su revisión académica
  (se guarda en `prepared_by` al publicar).
- **No bloquea:** el contenido real se publica por el flujo de cuatro ojos del ADR 0012 y la
  API y la web muestran el estado: «Pendiente de revisión académica…», «Devuelto para
  corrección…» o «Aprobado en la revisión académica del…».
- **Herramienta:** en la administración, el revisor consulta el contenido sin editarlo y revisa
  desde la ficha de cada estructura, relación o actividad, con su historial; las correcciones
  las aplican los editores en una versión nueva.
- La identidad del revisor no se publica en la API: consta en el historial interno.

## Justificación

Cumple a la vez el ADR 0025 (nada generado con IA se presenta como validado) y la decisión del
13-12-2026 (la revisión no bloquea la integración). El estado por versión hace verificable qué
está revisado, por quién y cuándo.

## Consecuencias

- Sustituye la consecuencia del ADR 0025 «no se publica contenido anatómico real hasta que haya
  revisor»: el contenido real se publica, marcado como pendiente.
- Falta **identificar a la persona** que hará la revisión y registrar su perfil.
- Las propuestas del [registro de revisión académica](../anatomy/ACADEMIC_REVIEW.md) se revisan
  con esta herramienta cuando afectan a contenido publicado.
