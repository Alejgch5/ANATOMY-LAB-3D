# 0031. Progreso del estudiante, estructuras estudiadas, recomendaciones y privacidad

- Estado: Aceptada
- Fecha: 2026-12-13

## Problema

La Fase 5 pide el progreso del estudiante. Hay que decidir qué se registra, qué significa
haber visto o estudiado una estructura sin evaluaciones (que llegan en la Fase 6), cómo se
recomiendan actividades sin inventar criterios pedagógicos y cómo se protegen unos datos que
son personales.

## Alternativas

1. **Registro detallado de eventos** (cada clic, tiempos por paso): permite analíticas finas,
   pero acumula datos personales sin un uso definido.
2. **Estado mínimo por actividad y por estructura:** paso actual, pasos vistos, finalización y
   un nivel por estructura.
3. **Analítica de terceros:** envía datos de estudiantes fuera de la plataforma.

## Decisión

Opción 2:

- **Por actividad** (`learning_progress`): estado (en curso o completada), paso actual, pasos
  vistos, cuántas veces se completó, versión de la actividad con la que se trabajó (la API
  indica `outdated` si se ha publicado otra) y fechas. Volver a empezar conserva el número de
  finalizaciones.
- **Por estructura** (`structure_mastery`), con dos niveles **definidos sin evaluaciones**:
  - **vista:** aparece en un paso recorrido (en la escena del paso, como estructura de la
    parada o como estructura que hay que identificar);
  - **estudiada:** es estructura clave de una actividad completada (se cuenta cuántas veces).

  El nivel **dominada** se reserva para la Fase 6, porque exige evaluar.

- **Recomendaciones explicables:** hasta 5 actividades sin empezar, cada una con su motivo, en
  este orden: de la misma región (o sus subregiones) que la última actividad; que comparten
  estructuras ya estudiadas; y el resto, de lo introductorio a lo avanzado. No hay
  puntuaciones opacas ni criterios pedagógicos inventados.
- **API** (contrato 1.4.0, con sesión): `/progress/dashboard/`, `/progress/activities/`
  (historial), `/progress/structures/` y, por actividad, `GET`, `PUT` (paso actual), `DELETE`
  (volver a empezar) y `POST .../complete/`. Solo se trabaja con actividades publicadas.
- **Privacidad:**
  - cada usuario solo ve sus propios datos;
  - no hay acceso desde la administración de Django ni analítica de terceros;
  - los datos se borran con la cuenta;
  - el acceso de docentes llegará con las instituciones (Fase 8), con su base legal;
  - una actividad retirada sigue en el historial, sin enlace.
- **Web:** «Mi progreso» (`/app/progress`), estado de cada actividad en el catálogo, «Continuar»
  en el paso guardado y guardado automático de cada paso de la guía con sesión. Sin sesión todo
  funciona igual, pero no se guarda nada.

## Justificación

El estado mínimo responde a lo que pide la fase (seguir por donde se iba, ver lo hecho,
recibir sugerencias) sin acumular datos sin finalidad. Definir «vista» y «estudiada» por lo que
la plataforma sabe con certeza evita presentar como dominio lo que no se ha evaluado.

## Consecuencias

- Los niveles y los motivos de recomendación son **propuestas técnicas**: el revisor académico
  debe confirmar si «vista» y «estudiada» son útiles didácticamente (ADR 0025).
- La política de privacidad y retención (jurisdicción por decidir) sigue pendiente antes de
  tener datos reales ([SECURITY](../SECURITY.md)).
- La Fase 6 añadirá «dominada» a partir de las evaluaciones, sin cambiar los niveles
  existentes.
