# Mediciones del cuerpo humano de Z-Anatomy

Mediciones del activo «Cuerpo humano (Z-Anatomy)» (ADR 0038), hechas el 15-12-2026 con la
herramienta del propio visor («Rendimiento → Medir el rendimiento (10 s)» y «Exportar las
métricas (JSON)»), siguiendo el [protocolo de medición](MEASUREMENT_PROTOCOL.md), una calidad por
contexto nuevo y con la caché vacía. Los JSON exportados están en [`data/`](data/).

> **Validez.** Mismo entorno que las [mediciones del cuerpo de BodyParts3D](BODY_MEASUREMENTS.md):
> la nube de desarrollo no tiene GPU y Chromium sin interfaz dibuja con **WebGL por software**
> (SwiftShader) en 4 núcleos, a 1920 × 1080. Valen los **pesos**, los **tiempos de descarga y
> análisis**, la **memoria**, el **número de llamadas y triángulos**, el **tiempo de la API** y la
> ausencia de errores. Los **FPS no cuentan** para los objetivos del
> [ADR 0027](../decisions/0027-perfiles-de-referencia-y-objetivos-de-rendimiento.md). Las
> mediciones en los equipos de referencia siguen **pendientes**.

## Modelo

| Nivel  | Archivo             | Bytes      | Triángulos | Mallas | Compresión                                 |
| ------ | ------------------- | ---------- | ---------- | ------ | ------------------------------------------ |
| HIGH   | `cuerpo-high.glb`   | 22 528 624 | 6 965 723  | 2583   | Draco; tubos de nervios y vasos a la mitad |
| MEDIUM | `cuerpo-medium.glb` | 11 991 780 | 2 864 723  | 2583   | Draco, simplificado                        |
| LOW    | `cuerpo-low.glb`    | 5 336 116  | 802 943    | 2583   | Draco, simplificado                        |

2583 nodos seleccionables para 1492 estructuras (997 nuevas y 495 de BodyParts3D). Las 906
curvas de Z-Anatomy (nervios y vasos), convertidas en tubos, aportaban la mitad de los 9,3
millones de triángulos de la exportación: en el nivel alto se simplifican a la mitad.

## Resultados por calidad

| Calidad | Nivel final | Descargado              | Descarga y análisis | Listo (LOD final) | API (manifiesto) | Memoria JS | Geometría | Llamadas | Triángulos dibujados | FPS medios / p95 (SwiftShader) |
| ------- | ----------- | ----------------------- | ------------------- | ----------------- | ---------------- | ---------- | --------- | -------- | -------------------- | ------------------------------ |
| Baja    | LOW         | 5 336 116 B             | LOW 467 ms          | 2,4 s             | 476 ms           | 124,9 MB   | 19,1 MB   | 2592     | 802 991              | 8,9 / 130 ms                   |
| Media   | MEDIUM      | 17 327 896 B (LOW+MED)  | 533 + 2506 ms       | 12,9 s            | 374 ms           | 307,1 MB   | 66,6 MB   | 2592     | 2 864 771            | 3,1 / 361 ms                   |
| Alta    | HIGH        | 27 864 740 B (LOW+HIGH) | 493 + 4893 ms       | 17,0 s            | 381 ms           | 440,6 MB   | 160,5 MB  | 5175     | 13 931 494           | 0,9 / 1280 ms                  |

- **Errores de renderizado, pérdidas de contexto y errores de carga: 0 / 0 / 0** en las tres.
- En calidad alta, llamadas y triángulos se duplican por la pasada de las sombras (como en los
  otros modelos).

## Lectura

El cuerpo de Z-Anatomy pesa lo mismo que el de BodyParts3D: algo menos en bytes y en memoria en el
nivel bajo (5,3 MB y 125 MB frente a 6,9 MB y 141 MB) y algo más en llamadas de dibujo (2592 frente
a 2238), porque tiene más objetos seleccionables (cada nervio y cada vaso con nombre). Valen las
mismas mejoras y la misma recomendación que en el [cuerpo de BodyParts3D](BODY_MEASUREMENTS.md):
**calidad baja** en dispositivos modestos hasta medir en los equipos de referencia.
