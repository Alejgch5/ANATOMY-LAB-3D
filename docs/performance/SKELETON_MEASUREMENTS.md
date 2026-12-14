# Mediciones del esqueleto real (BodyParts3D 4.0)

Primeras mediciones con un modelo real (Fase 6), hechas el 14-12-2026 con la herramienta del
propio visor («Rendimiento → Medir el rendimiento (10 s)» y «Exportar las métricas (JSON)»),
siguiendo el [protocolo de medición](MEASUREMENT_PROTOCOL.md). Los JSON exportados están en
[`data/`](data/).

> **Validez.** El entorno de desarrollo en la nube no tiene GPU: Chromium 158 sin interfaz
> dibuja con **WebGL por software** (SwiftShader) en 4 núcleos, a 1920 × 1080 y densidad de
> píxeles 1. Valen los **pesos**, los **tiempos de descarga y análisis**, la **memoria**, el
> **tiempo de la API** y la ausencia de errores. Los **FPS no cuentan** para los objetivos del
> [ADR 0027](../decisions/0027-perfiles-de-referencia-y-objetivos-de-rendimiento.md): miden la
> CPU del servidor. Las mediciones en los equipos de referencia siguen **pendientes**.

## Modelo

| Nivel  | Archivo                | Bytes     | Triángulos | Mallas | Compresión          |
| ------ | ---------------------- | --------- | ---------- | ------ | ------------------- |
| HIGH   | `esqueleto-high.glb`   | 2 144 408 | 581 818    | 242    | Draco               |
| MEDIUM | `esqueleto-medium.glb` | 1 381 676 | 309 304    | 242    | Draco, simplificado |
| LOW    | `esqueleto-low.glb`    | 674 372   | 105 140    | 242    | Draco, simplificado |

Cada malla es un nodo seleccionable: 242 nodos para 147 estructuras (las pares tienen dos y el
esternón, tres).

## Resultados por calidad

Primera carga con la caché vacía; la calidad se fija en la URL (`?calidad=baja|media|alta`). La
carga progresiva muestra primero el nivel LOW.

| Calidad | Nivel final | Descargado             | Descarga y análisis | Listo (LOD final) | API (manifiesto) | Memoria JS | Geometría | Llamadas | Triángulos dibujados | FPS medios / p95 (SwiftShader) |
| ------- | ----------- | ---------------------- | ------------------- | ----------------- | ---------------- | ---------- | --------- | -------- | -------------------- | ------------------------------ |
| Baja    | LOW         | 674 372 B              | LOW 225 ms          | 1,2 s             | 79 ms            | 54,2 MB    | 3,3 MB    | 251      | 105 188              | 51 / 22,5 ms                   |
| Media   | MEDIUM      | 2 056 048 B (LOW+MED)  | 258 + 312 ms        | 1,7 s             | 68 ms            | 77,6 MB    | 8,2 MB    | 251      | 309 352              | 20 / 54,7 ms                   |
| Alta    | HIGH        | 2 818 780 B (LOW+HIGH) | 271 + 521 ms        | 2,0 s             | 146 ms           | 82,4 MB    | 14,5 MB   | 493      | 1 163 684            | 7,6 / 139,9 ms                 |

Una primera serie, minutos antes, dio cifras parecidas (FPS 47,8 / 20,8 / 7,4; memoria JS
57,5 / 77,6 / 82,4 MB; API 64 / 72 / 74 ms): las diferencias son el ruido normal de un entorno
compartido. Los JSON del anexo son los de la segunda serie.

- **Errores de renderizado, pérdidas de contexto y errores de carga: 0 / 0 / 0** en las tres.
- En **calidad alta**, las llamadas y los triángulos se duplican porque el perfil activa las
  **sombras**: la pasada del mapa de sombras vuelve a dibujar las mallas y `renderer.info` la
  cuenta. No es el modelo dibujado dos veces.
- «Listo» incluye cargar la página y la aplicación desde el servidor de desarrollo de Vite.

## Selección (raycasting)

El visor no usa estructuras de aceleración (BVH): three.js prueba los triángulos de cada malla
cuya esfera envolvente corta el rayo. Coste medido en Node 24 (el mismo motor V8) con la
geometría decodificada y 1600 rayos desde la vista anterior:

| Nivel  | Media   | Percentil 95 | Máximo (incluye el calentamiento) |
| ------ | ------- | ------------ | --------------------------------- |
| LOW    | 0,03 ms | 0,12 ms      | 0,84 ms                           |
| MEDIUM | 0,05 ms | 0,20 ms      | 3,14 ms                           |
| HIGH   | 0,10 ms | 0,41 ms      | 3,23 ms                           |

Con el esqueleto, el clic y el resaltado al pasar el puntero (un rayo por fotograma como
máximo) no necesitan BVH. Habrá que volver a medirlo con los músculos, que tendrán más
geometría.

## Pendiente

1. Medir en los equipos de referencia (perfil mínimo, recomendado y Android de gama media),
   con la mediana de tres mediciones por calidad, y decidir con ellas el perfil inicial de cada
   clase de equipo y los umbrales de la calidad adaptativa (protocolo, sección «Análisis»).
   Lo hace una persona con los dispositivos: no se puede hacer desde la nube.
2. Comprobar si la calidad alta (sombras con 581 818 triángulos) llega a 60 FPS en el perfil
   recomendado; si no, valorar las sombras solo con el nivel MEDIUM o desactivarlas.
