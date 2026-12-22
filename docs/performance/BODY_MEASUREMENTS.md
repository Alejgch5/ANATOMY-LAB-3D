# Mediciones del cuerpo humano completo (BodyParts3D 4.0)

Mediciones del activo «Cuerpo humano (BodyParts3D 4.0)» (ADR 0037), hechas el 15-12-2026 con la
herramienta del propio visor («Rendimiento → Medir el rendimiento (10 s)» y «Exportar las
métricas (JSON)»), siguiendo el [protocolo de medición](MEASUREMENT_PROTOCOL.md), una calidad por
contexto nuevo y con la caché vacía. Los JSON exportados están en [`data/`](data/).

> **Validez.** Mismo entorno que las [mediciones del esqueleto](SKELETON_MEASUREMENTS.md): la
> nube de desarrollo no tiene GPU y Chromium 158 sin interfaz dibuja con **WebGL por software**
> (SwiftShader) en 4 núcleos, a 1920 × 1080. Valen los **pesos**, los **tiempos de descarga y
> análisis**, la **memoria**, el **número de llamadas y triángulos**, el **tiempo de la API** y la
> ausencia de errores. Los **FPS no cuentan** para los objetivos del
> [ADR 0027](../decisions/0027-perfiles-de-referencia-y-objetivos-de-rendimiento.md). Las
> mediciones en los equipos de referencia siguen **pendientes**.

## Modelo

| Nivel  | Archivo             | Bytes      | Triángulos | Mallas | Compresión          |
| ------ | ------------------- | ---------- | ---------- | ------ | ------------------- |
| HIGH   | `cuerpo-high.glb`   | 23 612 472 | 6 676 060  | 2229   | Draco               |
| MEDIUM | `cuerpo-medium.glb` | 12 852 564 | 2 839 064  | 2229   | Draco, simplificado |
| LOW    | `cuerpo-low.glb`    | 6 921 432  | 1 070 533  | 2229   | Draco, simplificado |

2229 nodos seleccionables para 1044 estructuras; el esqueleto es un 8 % del volumen de las
mallas originales.

## Resultados por calidad

| Calidad | Nivel final | Descargado              | Descarga y análisis | Listo (LOD final) | API (manifiesto) | Memoria JS | Geometría | Llamadas | Triángulos dibujados | FPS medios / p95 (SwiftShader) |
| ------- | ----------- | ----------------------- | ------------------- | ----------------- | ---------------- | ---------- | --------- | -------- | -------------------- | ------------------------------ |
| Baja    | LOW         | 6 921 432 B             | LOW 706 ms          | 3,2 s             | 549 ms           | 141,1 MB   | 38,3 MB   | 2238     | 1 070 581            | 5,7 / 207 ms                   |
| Media   | MEDIUM      | 19 773 996 B (LOW+MED)  | 765 + 4145 ms       | 13,3 s            | 459 ms           | 347,1 MB   | 81,2 MB   | 2238     | 2 839 112            | 2,4 / 446 ms                   |
| Alta    | HIGH        | 30 533 904 B (LOW+HIGH) | 811 + 8648 ms       | 19,2 s            | 566 ms           | 414,8 MB   | 172,7 MB  | 4467     | 13 352 168           | 0,7 / 1598 ms                  |

- **Errores de renderizado, pérdidas de contexto y errores de carga: 0 / 0 / 0** en las tres.
- En calidad alta, llamadas y triángulos se duplican por la pasada de las sombras (como en el
  esqueleto).
- El manifiesto tarda unos 0,5 s (frente a 0,08 s el del esqueleto): lleva los 2229 nodos con su
  estructura publicada.

## Lectura

Con todas las capas visibles, el cuerpo completo es unas diez veces más pesado que el esqueleto en
memoria, llamadas de dibujo y triángulos: **2238 llamadas por fotograma** y más de un millón de
triángulos ya en el nivel bajo. En equipos con GPU, el número de llamadas es lo que más pesa
(cada malla es un objeto seleccionable con su material). Mejoras posibles, por orden de coste:

1. Abrir el cuerpo con las capas profundas ocultas (vasos, nervios y órganos) o con la piel
   oculta; las capas ya existen y ocultar una malla la saca del dibujo.
2. Simplificar más el nivel bajo (hoy: 10 % de los vértices o el error máximo, lo que antes se
   alcance) y quitar las sombras en calidad media.
3. Cargar por capas (un archivo por sistema; alternativa 1 del ADR 0037).
4. Agrupar mallas del mismo material (`BatchedMesh`) conservando la selección por identificador.

Hasta medir en los equipos de referencia, la recomendación para dispositivos modestos es la
**calidad baja** (`?calidad=baja` o «Calidad gráfica» en la pestaña Rendimiento; el visor
también la reduce por sí solo cuando el rendimiento cae).
