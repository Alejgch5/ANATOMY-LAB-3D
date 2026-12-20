# Mediciones del cuerpo femenino del Human Reference Atlas

Mediciones del activo «Cuerpo femenino (Human Reference Atlas)» (ADR 0039), hechas el 20-12-2026
con la herramienta del propio visor («Rendimiento → Medir el rendimiento (10 s)» y «Exportar las
métricas (JSON)»), siguiendo el [protocolo de medición](MEASUREMENT_PROTOCOL.md), una calidad por
contexto nuevo y con la caché vacía. Los JSON exportados están en [`data/`](data/).

> **Validez.** Mismo entorno que las [mediciones del cuerpo de Z-Anatomy](Z_ANATOMY_MEASUREMENTS.md):
> la nube de desarrollo no tiene GPU y Chromium sin interfaz dibuja con **WebGL por software**
> (SwiftShader) en 4 núcleos, a 1920 × 1080. Valen los **pesos**, los **tiempos de descarga y
> análisis**, la **memoria**, el **número de llamadas y triángulos**, el **tiempo de la API** y la
> ausencia de errores. Los **FPS no cuentan** para los objetivos del
> [ADR 0027](../decisions/0027-perfiles-de-referencia-y-objetivos-de-rendimiento.md). Las
> mediciones en los equipos de referencia siguen **pendientes**.

## Modelo

| Nivel  | Archivo                      | Bytes      | Triángulos | Mallas | Compresión          |
| ------ | ---------------------------- | ---------- | ---------- | ------ | ------------------- |
| HIGH   | `cuerpo-femenino-high.glb`   | 11 779 248 | 4 052 250  | 927    | Draco, simplificado |
| MEDIUM | `cuerpo-femenino-medium.glb` | 5 346 012  | 1 333 387  | 927    | Draco, simplificado |
| LOW    | `cuerpo-femenino-low.glb`    | 1 957 948  | 284 678    | 927    | Draco, simplificado |

927 mallas: 832 nodos seleccionables para 523 estructuras y 95 de contexto. El original tiene 7,3
millones de triángulos en esas mallas, muy desiguales (la encía inferior sola tiene 739 000): cada
nivel tiene un presupuesto de triángulos por superficie (250 000, 80 000 y 20 000 por m², con un
mínimo por malla de 10 000, 3000 y 500) y meshoptimizer simplifica cada malla hasta su
presupuesto, sin pasar de un error relativo de 0,1 %, 0,5 % y 2 %.

## Resultados por calidad

| Calidad | Nivel final | Descargado              | Descarga y análisis | Listo (LOD final) | API (manifiesto) | Memoria JS | Geometría | Llamadas | Triángulos dibujados | FPS medios / p95 (SwiftShader) |
| ------- | ----------- | ----------------------- | ------------------- | ----------------- | ---------------- | ---------- | --------- | -------- | -------------------- | ------------------------------ |
| Baja    | LOW         | 1 957 948 B             | LOW 507 ms          | 2,6 s             | 532 ms           | 77,6 MB    | 6,9 MB    | 936      | 284 726              | 19,5 / 59 ms                   |
| Media   | MEDIUM      | 7 303 960 B (LOW+MED)   | 329 + 1003 ms       | 4,0 s             | 182 ms           | 149,7 MB   | 31,1 MB   | 936      | 1 333 435            | 5,8 / 193 ms                   |
| Alta    | HIGH        | 13 737 196 B (LOW+HIGH) | 398 + 1953 ms       | 6,3 s             | 178 ms           | 214,6 MB   | 93,5 MB   | 1863     | 8 104 548            | 1,4 / 784 ms                   |

- **Errores de renderizado, pérdidas de contexto y errores de carga: 0 / 0 / 0** en las tres.
- La API de la calidad baja (532 ms) es la primera petición tras arrancar el stack; en las otras
  dos, con la base de datos ya en caliente, baja a menos de 200 ms.
- En calidad alta, llamadas y triángulos se duplican por la pasada de las sombras (como en los
  otros modelos).

## Lectura

Es el modelo real más ligero: en calidad baja pesa menos de la mitad que el de Z-Anatomy (2,0 MB
frente a 5,3 MB, 78 MB de memoria frente a 125 MB y 936 llamadas frente a 2592), y en calidad alta
está listo en 6,3 s frente a 17 s. La calidad media es razonable para equipos de sobremesa; hasta
medir en los equipos de referencia se mantiene la recomendación de los otros modelos: **calidad
baja** en dispositivos modestos.
