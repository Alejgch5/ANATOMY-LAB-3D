# 0025. Proceso de revisión académica del contenido anatómico

- Estado: Aceptada (decisión del responsable del proyecto; revisor pendiente de identificar)
- Fecha: 2026-12-09

## Problema

El documento maestro exige contenido académico verificado y prohíbe presentar como validado lo
que no lo está: «La IA no puede certificar por sí sola que un contenido médico es correcto».
Hasta ahora, el modelo de datos, el orden de disección y la organización de la ficha son
propuestas generadas con ayuda de IA y marcadas como pendientes de un revisor que no existía.

## Alternativas

1. **Revisión entre editores:** el flujo a cuatro ojos ya obliga a que verifique otra
   persona, pero no garantiza competencia anatómica.
2. **Validación por IA:** no se admite.
3. **Revisor académico especializado:** una persona con formación anatómica valida el
   contenido y las reglas antes de publicar contenido real.

## Decisión

Opción 3, decidida por el responsable del proyecto el 9 de diciembre de 2026:

- **Perfil:** médico anatomista o docente de Anatomía Humana. Se buscará; hoy no está
  identificado.
- **Alcance:** valida el contenido anatómico y el orden de disección, y también las reglas y
  propuestas del modelo que afectan a ese contenido. Están enumeradas, con su ubicación, en el
  [registro de revisión académica](../anatomy/ACADEMIC_REVIEW.md).
- **Regla sobre la IA:** ningún contenido generado por IA, o con ayuda de IA, se considera
  validado sin la revisión del revisor académico. Hasta entonces se marca como **propuesta**,
  en la documentación y en la interfaz cuando se muestra.
- **Registro verificable:** cada revisión deja constancia en el registro de revisión académica
  de quién revisa (nombre y titulación), cuándo, qué elementos, con qué decisión (aprobado,
  cambios o rechazado) y qué cambios produce. El contenido se revisa en la herramienta
  editorial, cuyo historial de transiciones y versiones queda auditado.
- **Flujo editorial:** para el contenido real, el paso «Verificar» lo hace el revisor
  académico. Hasta que el sistema lo imponga, es una norma de la
  [guía editorial](../anatomy/EDITORIAL_GUIDE.md).

## Justificación

Es la única opción que cumple el documento maestro y la decisión del responsable. El
registro convierte la revisión en algo comprobable: qué está revisado, por quién y cuándo.

## Consecuencias

- No se publica contenido anatómico real hasta que haya revisor. La demostración de la Fase 4
  sigue usando datos ficticios marcados como tales.
- **Propuesta pendiente de autorización:** que el sistema imponga la regla con un rol propio
  de revisor académico, exigido para verificar y publicar contenido real (el contenido
  ficticio de desarrollo seguiría como hoy), y con la titulación registrada. Hoy cualquier
  editor distinto del autor puede verificar.
- Cada propuesta del registro que se apruebe o cambie se refleja en su ADR o en el código, con
  referencia a la revisión.

## Actualización del 13-12-2026

El responsable autorizó el rol de revisor académico y pidió que la revisión sea progresiva y no
bloquee el desarrollo ni la integración de modelos 3D. Se implementa como revisión paralela a la
publicación, con estado visible por versión: ver [ADR 0032](0032-revision-academica-progresiva.md).
Queda sustituida la consecuencia «no se publica contenido anatómico real hasta que haya
revisor». Sigue pendiente identificar a la persona.
