# 0014. Relaciones con sentido canónico, calificadores y accidentes

- Estado: Aceptada (las reglas anatómicas, pendientes de confirmación por el revisor)
- Fecha: 2026-12-08

## Problema

El documento maestro define 20 tipos de relación, de los que 5 son inversos de otros
(INNERVATED_BY / INNERVATES...). Además, `MuscleDetail` y otros detalles repiten hechos
que ya son relaciones (origen, inserción, inervación, irrigación), y las relaciones
espaciales dependen del contexto.

## Alternativas

1. Guardar los 20 tipos y ambos sentidos: duplicación e incoherencias posibles.
2. Guardar un sentido canónico y derivar el inverso, con los atributos relacionales solo
   como relaciones.

## Decisión

- **Catálogo** `relationship_types` con 15 tipos canónicos y su inverso, más
  `ANASTOMOSES_WITH` (ampliación justificada por las anastomosis arteriales): 16 en total.
- Las relaciones simétricas (`ARTICULATES_WITH`, `ADJACENT_TO`, `ANASTOMOSES_WITH`) se
  guardan con el origen de menor UUID, lo que impide duplicarlas en ambos sentidos.
- **Calificadores:**
  - `INNERVATES` admite motor, sensitivo, simpático o parasimpático;
  - `DRAINS_TO` admite venoso o linfático.
  - Lo garantiza una restricción `CHECK`.
- **Precisión:** accidente de origen y de destino (p. ej., la apófisis exacta de una
  inserción), región de contexto y nota de contexto.
- **Reglas de dominio** (propuesta, `apps/anatomy/rules.py`):
  - `INNERVATES` parte de nervios, plexos o ganglios;
  - `SUPPLIES` parte de arterias o vasos;
  - `ARTICULATES_WITH` une huesos o cartílagos;
  - `BRANCH_OF`, `CONTINUES_AS` y `ANASTOMOSES_WITH` unen estructuras de la misma familia.
- **Detalles por tipo** solo con atributos propios (acción, trayecto, raíces, cápsula...);
  lo relacional sale de las relaciones.
- La API muestra cada relación desde la estructura consultada, con el tipo inverso cuando es
  entrante, y la categoría (funcional, estructural o topográfica).

## Justificación

Cada hecho anatómico se guarda una sola vez, con su fuente y su revisión, y se puede
consultar en ambos sentidos.

## Consecuencias

- El revisor anatómico debe confirmar:
  - la interpretación de `SUPPLIES` (irrigación);
  - los calificadores;
  - las reglas de dominio;
  - `ANASTOMOSES_WITH`.
- Cambiar una regla es un cambio de código con pruebas; cambiar una etiqueta, una
  migración de datos.
