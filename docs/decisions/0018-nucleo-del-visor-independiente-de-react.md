# 0018. Núcleo del visor independiente de React, integrado con React Three Fiber

- Estado: Aceptada
- Fecha: 2026-12-08

## Problema

La sección 8.4 exige separar el visor en 16 componentes (de `AnatomyViewer` a
`AnnotationManager`), independientes y testeables. El stack obligatorio incluye React Three
Fiber (R3F) y Drei. Hay que decidir dónde vive la lógica del visor y cómo se integra con
React sin que el estado 3D dependa de los componentes de la interfaz.

## Alternativas

1. **Todo en componentes de R3F** (mallas declarativas, hooks): es idiomático, pero mezcla
   el estado anatómico con React, dificulta las pruebas sin navegador e impide reutilizarlo
   en otra interfaz (p. ej., la móvil).
2. **Núcleo en TypeScript sobre Three.js, sin React** (`packages/viewer-core`), con R3F solo
   como anfitrión del lienzo y del bucle de render.
3. **Three.js sin R3F:** cumple la separación, pero incumple el stack obligatorio.

## Decisión

- `packages/viewer-core` contiene los 16 componentes de la sección 8.4 más `PointerInput` y
  `BenchmarkRunner`, y una fachada `AnatomyViewer` con comandos, un estado inmutable
  observable (`ViewerStore`, compatible con `useSyncExternalStore`) y eventos.
- Lo que depende del navegador se inyecta: los controles de cámara (`ControlsAdapter`,
  implementado con camera-controls), el analizador glTF (`GltfParser`, con GLTFLoader, Draco,
  KTX2 y Meshopt), `fetch`, el reloj y el renderer (`RendererLike`).
- La web monta el lienzo con R3F (`ViewerCanvas.tsx`, el único archivo que lo importa) y Drei
  aporta el gizmo de orientación. Un componente puente conecta el renderer, la escena y la
  cámara de R3F al núcleo y llama a `update()` en cada fotograma.
- El gizmo de Drei es solo indicativo (`disabled`): su clic anima la cámara por su cuenta y
  chocaría con camera-controls. Las vistas anatómicas son botones accesibles del panel.

## Justificación

El núcleo se prueba en Node con objetos reales de Three.js (raycasting, cajas, planos y
materiales funcionan sin WebGL). Cumple el stack sin atar la lógica a React y deja la puerta
abierta a reutilizarlo en la aplicación móvil (Fase 7).

## Consecuencias

- La web solo traduce la interfaz a comandos: sus pruebas usan el núcleo real con un lienzo
  simulado, y las E2E cubren el lienzo con WebGL real.
- La fachada concentra la coordinación (unas 900 líneas de métodos cortos). La lógica de cada
  área vive en su componente; si crece, se dividirá por áreas.
- R3F reconfigura el renderer cuando cambian sus propiedades. Por eso la densidad de píxeles
  y las sombras se pasan también como propiedades del lienzo, coherentes con el perfil.
