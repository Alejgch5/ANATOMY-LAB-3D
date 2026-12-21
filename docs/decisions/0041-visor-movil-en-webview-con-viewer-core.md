# 0041. Visor 3D móvil: el núcleo del visor en una WebView con interfaz nativa

- Estado: Aceptada
- Fecha: 2026-12-21

## Problema

La Fase 7 entrega la aplicación móvil (React Native, Expo y TypeScript, sección 4.3 del
documento maestro). La sección exige diseñar y probar la experiencia 3D **específicamente para
React Native**, no dar por hecho que React Three Fiber para navegador funcione allí y evaluar
una integración compatible con el renderizado 3D, o Unity solo con una justificación de
rendimiento y mantenimiento.

El visor de la web es el paquete `viewer-core` (Three.js r187 sin React, ADR 0018). Los cuatro
modelos reales (ADR 0033, 0037, 0038 y 0039) están comprimidos con Draco
(`KHR_draco_mesh_compression`) y tienen tres niveles de detalle; el nivel bajo pesa entre
0,7 y 6,9 MB.

## Alternativas

1. **React Three Fiber nativo con `expo-gl`**: reutiliza Three.js, pero dentro del motor de
   JavaScript de React Native (Hermes) y con WebGL emulado por `expo-gl`.
2. **`react-native-filament`** (motor Filament): rendimiento nativo y glTF, pero otra API; no
   comparte código con la web y necesita compilaciones nativas propias (no funciona en Expo Go).
3. **La página del visor en una WebView** (`react-native-webview`): el mismo `viewer-core` corre
   en el motor web del sistema (Chromium en Android, WebKit en iOS) y la interfaz es nativa.
4. **Unity como biblioteca**: máximo rendimiento y herramientas 3D, pero un segundo motor que
   mantener, más peso, licencias y compilaciones complejas.

## Pruebas técnicas

Hechas en el contenedor de desarrollo (sin dispositivos físicos) el 21-12-2026:

1. **Entorno de JavaScript de React Native 0.88.2** (el de Expo SDK 58), según el código del
   paquete publicado: `setUpXHR.js` y `setUpTimers.js` instalan `fetch`, `XMLHttpRequest`,
   `WebSocket`, `Blob`, `FileReader`, `URL`, temporizadores y `requestAnimationFrame`, pero
   **ninguna API `Worker`**. `DRACOLoader` de Three.js r187 decodifica en Web Workers
   (`new Worker(...)` en `examples/jsm/loaders/DRACOLoader.js`). La opción 1 obligaría a
   recodificar todos los modelos sin Draco (descargas varias veces mayores) o a decodificar en
   el hilo de la interfaz, y a reescribir la entrada del visor (`PointerInput` y
   `camera-controls` usan eventos del DOM).
2. **`react-native-webview` 14.0.1** (la versión de Expo SDK 58), según sus tipos y su código
   nativo: `allowFileAccess` (Android, desactivado por defecto), `allowFileAccessFromFileURLs`
   (Android e iOS), `allowingReadAccessToURL` (iOS, vía `loadFileURL:allowingReadAccessToURL:`),
   `onRenderProcessGone` (Android) y `onContentProcessDidTerminate` (iOS) para recuperarse si el
   sistema cierra el proceso web, e `injectJavaScript` y `postMessage` para el puente.
3. **Prototipo que es ya la implementación** (`packages/viewer-bridge`): página de un solo
   archivo HTML de 1,13 MB con `viewer-core`, Three.js y el decodificador Draco incrustado (el
   binario WebAssembly en base64). Cargada desde `file://` en Chromium con el perfil de un
   Pixel 7 (pantalla táctil, ventana de 412 × 839 px, densidad 2,625), WebGL por software y lectura de
   archivos locales permitida, como en la WebView de Android: los cinco modelos cargan, el toque
   selecciona estructuras, la selección fijada de las preguntas resiste otros toques y las capas
   responden. Tiempos y memoria en [MOBILE_SPIKE](../performance/MOBILE_SPIKE.md): de 82 ms
   (modelo FICTICIO) a 568 ms (cuerpo de Z-Anatomy, 83 MB de memoria de JavaScript); con la CPU
   cuatro veces más lenta, 0,73 s (cuerpo femenino) y 1,62 s (cuerpo de BodyParts3D).
4. **Expo SDK 58 en el monorepositorio pnpm**: `expo export` genera los paquetes de JavaScript
   para Android e iOS (bytecode de Hermes, 2,5 MB cada uno) sin cambiar el modo de instalación
   de pnpm.

## Decisión

- **La página del visor** (`packages/viewer-bridge`) monta `viewer-core` a pantalla completa en
  una WebView. La **interfaz es nativa** (fichas, capas, búsqueda, preguntas, descargas) y habla
  con la página mediante un **protocolo tipado y validado** en los dos lados (comandos de la app
  y eventos de la página, con un sobre de origen y versión).
- **Los modelos los descarga la app** de forma nativa (`expo-file-system`), comprueba su
  SHA-256 con el manifiesto y los guarda en su almacenamiento; la página **solo lee archivos
  locales** (URL relativas a ella o `file://`) y nunca descarga nada de la red. Así funciona
  igual con conexión y sin ella (ADR 0043).
- El HTML de la página viaja como recurso de la app, se copia al almacenamiento junto a los
  modelos y se abre como archivo local, con la lectura de archivos locales permitida solo para
  esa página: la WebView no navega a ninguna otra dirección.
- **Nivel de detalle**: bajo por defecto en el móvil; medio, opcional en los ajustes; el alto no
  se ofrece (hasta 13 millones de triángulos en la web, ADR 0037). La calidad adaptativa del
  núcleo sigue activa.
- **Táctil**: un dedo gira, dos acercan y desplazan (`camera-controls`) y un toque selecciona,
  con una tolerancia de 10 px para el temblor del dedo (`TOUCH_CLICK_TOLERANCE_PX`; Android usa
  8 dp por defecto para distinguir un toque de un desplazamiento).
- **Fuera del alcance de esta decisión**: texturas KTX2 (ningún modelo actual las tiene; el
  transcodificador no se incluye) y rótulos sobre el modelo.
- No se adopta Unity: las pruebas no muestran que sea necesario.

## Justificación

- **Un solo motor 3D** para la web y el móvil, ya probado en Chromium, Firefox y WebKit
  (ADR 0035): lo que se corrija en uno sirve al otro.
- El motor web del sistema trae lo que el visor necesita (WebGL, Web Workers y WebAssembly), así
  que la cadena de activos con Draco no cambia.
- La opción 1 exigiría recodificar los activos y reescribir la entrada sin una ganancia
  demostrada; la 2 y la 4 duplicarían el visor entero.
- Se puede probar: el protocolo y el controlador con pruebas unitarias, la página real con
  Playwright y la app en emuladores (ADR 0044).

## Consecuencias

- La memoria del proceso web es limitada, sobre todo en iOS. Se mitiga con el nivel bajo por
  defecto y con la recuperación si el sistema cierra ese proceso: se recarga la página y se
  restaura el modelo.
- **El rendimiento en dispositivos reales está sin medir.** El WebGL por software del contenedor
  no representa una GPU móvil. Los objetivos de la ADR 0027 se comprobarán en dispositivos de
  referencia, que sigue pendiente de decidir el responsable.
- La página debe reconstruirse (`pnpm --filter @anatomy-lab/viewer-bridge build`) antes de
  empaquetar la app; los scripts de la app lo hacen solos.
- React Three Fiber declara Expo y React Native como dependencias opcionales; un gancho de pnpm
  (`.pnpmfile.cjs`) evita que la web las instale.
