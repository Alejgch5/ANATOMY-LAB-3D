# Prueba técnica del visor 3D móvil (Fase 7)

Mediciones que apoyan la [ADR 0041](../decisions/0041-visor-movil-en-webview-con-viewer-core.md):
la página del visor (`packages/viewer-bridge`) cargada desde un archivo local, como la abrirá la
WebView de la app.

> **No son mediciones de dispositivos.** El contenedor no tiene GPU ni dispositivos físicos: el
> WebGL es por software (SwiftShader) y la CPU es la de un servidor. Prueban que la integración
> funciona (archivos locales, decodificador Draco incrustado, toque, selección fijada y capas) y
> dan una referencia relativa entre modelos. Los objetivos de rendimiento se comprobarán en los
> dispositivos de referencia ([ADR 0027](../decisions/0027-perfiles-de-referencia-y-objetivos-de-rendimiento.md)),
> pendientes de decidir.

## Método

- Fecha: 21-12-2026. Página: `viewer.html` de 1 125 739 bytes (núcleo, Three.js r187 y Draco).
- Navegador: Chromium 153 de Playwright con el perfil **Pixel 7** (Android 14, ventana de
  412 × 839 px, densidad 2,625, pantalla táctil), WebGL por software (`--use-angle=swiftshader`)
  y lectura de archivos locales permitida (`--allow-file-access-from-files`, el equivalente de
  `allowFileAccessFromFileURLs` en la WebView de Android).
- CPU del contenedor: Intel Xeon a 2,1 GHz, 4 núcleos. La segunda tanda usa la ralentización de
  CPU de Chromium (×4) como aproximación grosera de un móvil de gama media.
- Por modelo: se copia el GLB de nivel bajo a una carpeta local, se escribe el manifiesto con la
  URL local y sin suma (la app la comprueba al descargar), se envía el comando `load` y se mide
  hasta el evento `loaded`. Después: un toque sobre el modelo (`pick`), `lockSelection` con la
  estructura tocada y un segundo toque (la selección debe seguir igual) y `setLayerVisible` de la
  primera capa.
- Calidad LOW (densidad de píxeles 1, sin antialiasing ni sombras).

## Resultados

| Modelo                      | Nodos | GLB bajo (bytes) |  Carga | Memoria JS | Toque | Selección fijada | Capa oculta |
| --------------------------- | ----: | ---------------: | -----: | ---------: | ----- | ---------------- | ----------- |
| [FICTICIO] Brazo de ejemplo |    20 |           21 416 |  82 ms |       8 MB | Sí    | Sí               | Sí          |
| Esqueleto (BodyParts3D)     |   242 |          674 372 | 182 ms |      18 MB | —     | —                | Sí          |
| Cuerpo femenino (HRA)       |   832 |        1 957 948 | 296 ms |      39 MB | Sí    | Sí               | Sí          |
| Cuerpo humano (BodyParts3D) | 2 229 |        6 921 432 | 556 ms |      81 MB | Sí    | Sí               | Sí          |
| Cuerpo humano (Z-Anatomy)   | 2 583 |        5 336 116 | 568 ms |      83 MB | Sí    | Sí               | Sí          |

Con la CPU ralentizada ×4: cuerpo femenino (HRA) 730 ms y 39 MB; cuerpo humano (BodyParts3D)
1 620 ms y 80 MB.

- «—»: el toque en el centro de la pantalla cae entre los huesos del esqueleto (no hay estructura
  que seleccionar), así que no se probó la selección fijada con ese modelo.
- Ningún error de JavaScript ni de WebGL en ninguna carga.
- Los gestos con un dedo funcionan, pero su tiempo no se puede interpretar: con WebGL por
  software cada fotograma del cuerpo completo tarda cientos de milisegundos.

## Pendiente

- Repetir en los dispositivos de referencia (Android de gama media e iPhone) con el protocolo de
  [MEASUREMENT_PROTOCOL](MEASUREMENT_PROTOCOL.md): FPS al girar, memoria y tiempo de arranque.
- Medir el límite de memoria del proceso web en iOS con el nivel medio.
