# Motor 3D anatómico

> **Implementado en la Fase 3 (versión 0.3.0), integrado con el atlas en la Fase 4 (versión
> 0.4.0) y con el aprendizaje en la Fase 5 (versión 0.5.0).** El visor funciona con WebGL real
> y cubre las 20 funciones obligatorias de la sección 8.2; desde la Fase 4 muestra la ficha de
> cada estructura, sus relaciones y su recorrido, y se abre desde el atlas con una estructura
> seleccionada; desde la Fase 5 reproduce las escenas de lecciones, recorridos y disecciones
> guiadas. Hoy solo muestra un
> **modelo geométrico FICTICIO** de prueba: no hay modelos anatómicos con licencia aprobada
> ([LICENSING](LICENSING.md)). Decisiones: ADR [0018](decisions/0018-nucleo-del-visor-independiente-de-react.md),
> [0019](decisions/0019-convencion-de-ejes-y-orden-de-diseccion.md),
> [0020](decisions/0020-modelo-ficticio-herramientas-de-activos-y-decodificadores.md),
> [0021](decisions/0021-pintado-bajo-demanda-calidad-adaptativa-y-metricas.md),
> [0024](decisions/0024-distribucion-del-visor-ficha-barra-inferior-y-arbol.md) y
> [0030](decisions/0030-escenas-de-los-pasos-y-guia-en-el-visor.md).

## Requisitos y dónde se cumplen

| #   | Función (sección 8.2)          | Implementación                                                                                 |
| --- | ------------------------------ | ---------------------------------------------------------------------------------------------- |
| 1   | Rotación 360°                  | camera-controls: arrastrar, flechas del teclado                                                |
| 2   | Zoom                           | Rueda o pellizco (hacia el cursor), `+` y `−`; límites según el tamaño del modelo              |
| 3   | Desplazamiento de cámara       | Botón derecho o dos dedos                                                                      |
| 4   | Selección individual           | Clic en el modelo (`RaycastManager`) o en la lista; teclado: `Esc` la quita                    |
| 5   | Resaltado                      | `HighlightManager`: seleccionada, comparadas, bajo el puntero y relacionadas                   |
| 6   | Ocultar estructuras            | Panel de selección; `VisibilityController.hide`                                                |
| 7   | Mostrar estructuras            | «Mostrar en el modelo» (`reveal`) y «Mostrar todo»                                             |
| 8   | Aislar estructuras             | Aislar (el resto se oculta) o aislar con el resto translúcido                                  |
| 9   | Transparencia                  | Por estructura y por capa (`TransparencyController`)                                           |
| 10  | Capas anatómicas               | Pestaña «Capas»: las 13 capas más la de contexto, con visibilidad y opacidad                   |
| 11  | Disección virtual              | Control de disección: retira capas de superficial a profunda (`DissectionController`)          |
| 12  | Etiquetas                      | Ninguna, solo la selección o todas (`AnnotationManager` + capa HTML)                           |
| 13  | Relaciones anatómicas          | Relaciones publicadas de la API, resaltadas por categoría y con guías (`RelationshipRenderer`) |
| 14  | Búsqueda                       | Por nombre en español, inglés o latín y por código, sin distinguir tildes                      |
| 15  | Cámara configurable            | Campo de visión (20-75°) y animaciones de cámara activables                                    |
| 16  | Vistas anatómicas predefinidas | Anterior, posterior, lateral izquierda y derecha, superior e inferior                          |
| 17  | Planos anatómicos              | Sagital, coronal y transversal: posición y mitad conservada                                    |
| 18  | Comparación de estructuras     | Hasta 4 estructuras (Ctrl o Mayús al hacer clic, o «+» en la lista): colores propios y tabla   |
| 19  | Exploración por regiones       | Filtro de región (catálogo de la API) que se aplica también al modelo                          |
| 20  | Exploración por sistemas       | Filtro de sistema, igual que el de región                                                      |

**Capas (sección 8.3):** piel, tejido subcutáneo, fascia, músculos, tendones, ligamentos,
huesos, articulaciones, nervios, arterias, venas, órganos y estructuras linfáticas. La geometría
sin estructura asignada forma la capa «Sin capa (contexto)». **Ocultar no elimina tejido:**
ninguna operación modifica la geometría (las capas cambian `visible` y los cortes se hacen en
el shader).

## Arquitectura

```mermaid
flowchart TB
  subgraph Web[apps/web · features/viewer]
    Page[ViewerPage: paneles, barra de estado, selección]
    Canvas[ViewerCanvas: lienzo de React Three Fiber + gizmo de Drei]
    Labels[LabelsOverlay: etiquetas HTML]
  end
  subgraph Core[packages/viewer-core · TypeScript + Three.js, sin React]
    AV[AnatomyViewer · fachada, comandos, estado observable y eventos]
    SM[SceneManager]
    CM[CameraManager]
    LM[LightingManager]
    RM[RendererManager]
    ML[ModelLoader]
    MC[ModelCache]
    MR[ModelRegistry]
    SEL[SelectionManager]
    RC[RaycastManager]
    HM[HighlightManager]
    VC[VisibilityController]
    TC[TransparencyController]
    DC[DissectionController]
    RR[RelationshipRenderer]
    AM[AnnotationManager]
    PI[PointerInput]
    BR[BenchmarkRunner]
  end
  API[(API /api/v1/anatomy)]
  Files[(Archivos GLB: CDN · en desarrollo, /dev-assets)]

  Page -- comandos --> AV
  AV -- store y eventos --> Page
  Canvas -- renderer, escena, cámara, lienzo --> AV
  AV -- evento frame --> Labels
  ML --> Files
  Page -- manifiesto, catálogos, fichas y relaciones --> API
```

- **`packages/viewer-core`** contiene todo el estado y la lógica del visor. No importa React y
  se prueba en Node, sin navegador ni WebGL. Los 16 componentes de la sección 8.4 son clases
  independientes con sus propias pruebas. Se añaden `PointerInput` (clic frente a arrastre,
  gestos de varios dedos) y `BenchmarkRunner` (medición reproducible). Lo que depende del
  navegador vive en `src/adapters/`: camera-controls y GLTFLoader con Draco, KTX2 y Meshopt.
- **`AnatomyViewer`** es la fachada: conecta los componentes, expone comandos (`select`,
  `hide`, `isolate`, `setPlane`, `setQuality`...) y publica un estado inmutable (`ViewerStore`,
  compatible con `useSyncExternalStore`) y eventos (`pick`, `loaded`, `error`, `invalidate`,
  `frame`, `qualitychange`).
- **La web** solo traduce la interfaz a comandos y pinta el estado. `ViewerCanvas.tsx` es el
  único archivo que importa React Three Fiber; el resto del visor web se prueba en jsdom con el
  núcleo real y un lienzo simulado.
- El visor es **público** (ADR 0016) y se descarga solo al abrirlo (`React.lazy`): Three.js no
  entra en el paquete principal.

| Componente               | Responsabilidad                                                                                                                                                                |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `AnatomyViewer`          | Fachada; carga progresiva; conserva el estado al cambiar de nivel de detalle; teclado; métricas                                                                                |
| `SceneManager`           | Raíz `anatomy-root` y sustitución del modelo visible                                                                                                                           |
| `CameraManager`          | Vistas anatómicas, encuadre, campo de visión, planos de recorte y límites de zoom según el modelo, teclado, movimiento reducido; los controles se inyectan (`ControlsAdapter`) |
| `LightingManager`        | Luz hemisférica, principal y de relleno ajustadas al modelo; sombras del perfil alto                                                                                           |
| `RendererManager`        | Recorte local, tono ACES, sRGB, fondo oscuro, pérdida de contexto y errores de shader, estadísticas por fotograma                                                              |
| `ModelLoader`            | Descarga con progreso, verificación SHA-256, cancelación y análisis glTF                                                                                                       |
| `ModelCache`             | LRU por perfil; libera (`dispose`) lo expulsado salvo si está en escena; estima la memoria                                                                                     |
| `ModelRegistry`          | Índice nodo ↔ estructura del manifiesto, instancias (izquierda/derecha), nodos ausentes y sin mapear                                                                           |
| `SelectionManager`       | Selección individual y múltiple (comparación, máximo 4)                                                                                                                        |
| `RaycastManager`         | Rayo puntero-escena que respeta visibilidad, modo fantasma, opacidad y planos de corte                                                                                         |
| `HighlightManager`       | Resaltado sin tocar los materiales originales                                                                                                                                  |
| `VisibilityController`   | Ocultar, mostrar, aislar, capas, disección y filtros; explica por qué no se ve una estructura                                                                                  |
| `TransparencyController` | Opacidad por estructura, por capa y modo fantasma                                                                                                                              |
| `DissectionController`   | Pasos de disección y planos sagital, coronal y transversal                                                                                                                     |
| `RelationshipRenderer`   | Resalta las relacionadas presentes en el modelo y traza guías desde la de origen                                                                                               |
| `AnnotationManager`      | Posición en pantalla de las etiquetas por instancia, sin solapes ni etiquetas de la parte cortada                                                                              |
| `PointerInput`           | Clic sin arrastre (tolerancia de 5 px), clic aditivo, doble clic, paso del ratón                                                                                               |
| `BenchmarkRunner`        | Giro de 360° pintando sin pausa y resumen de los tiempos de fotograma                                                                                                          |

`MaterialStates` (no es un gestor, sino el estado compartido de apariencia) clona el material de
cada malla una sola vez. Así una estructura nunca cambia el aspecto de otra que comparta material,
y al descargar el modelo se devuelven los originales.

## Convención de ejes

Posición anatómica, en metros (unidades de glTF): **Y+ superior, Z+ anterior y X+ izquierda
del sujeto**, que mira hacia +Z. En la vista anterior, la izquierda del sujeto aparece a la
derecha de la pantalla, como en un atlas. El gizmo de orientación rotula los ejes positivos
(Izq, Sup, Ant). Los modelos deben exportarse con esta orientación (ADR 0019).

## Carga y caché

1. La web pide el manifiesto (`GET /api/v1/anatomy/assets/{id}/manifest/`) y registra su
   tiempo de respuesta (métrica de la API).
2. Con el lienzo creado (KTX2 necesita el renderer), `loadManifest` elige el archivo según el
   perfil (`chooseFile`: nivel preferido y, si falta, el siguiente). Con **carga progresiva**
   muestra primero el nivel LOW y lo sustituye después por el preferido. Si es el mismo
   activo, se conservan selección, capas, ocultas, cortes y relaciones.
3. `ModelLoader` descarga en flujo, informa del progreso y **verifica la suma SHA-256** del
   manifiesto antes de analizar el archivo. Si no coincide, el modelo no se muestra.
4. `ModelCache` conserva los modelos descargados (2, 4 o 6 según el perfil). Volver a un nivel
   ya visto no descarga nada y lo expulsado se libera de la GPU.
5. Una carga nueva cancela la anterior (`AbortController`), y un fallo inesperado al preparar
   el modelo lo retira de la escena en lugar de dejarlo a medias.

## Manifiestos

El manifiesto se genera desde la base de datos y nunca se escribe a mano. Solo incluye nodos
**verificados** de estructuras **publicadas**. Desde el contrato **1.2.0**, cada nodo trae el
nombre trilingüe de la estructura, de modo que el visor no necesita otra petición para
mostrarlo. Ejemplo con el activo ficticio:

```json
{
  "manifest_version": 1,
  "asset": {
    "id": "<uuid>",
    "title": "[FICTICIO] Modelo de ejemplo del brazo",
    "version": "1.0.0",
    "region": "arm",
    "layer": null,
    "lods": ["HIGH", "LOW"],
    "files": [
      {
        "lod": "HIGH",
        "format": "GLB",
        "url": "/dev-assets/ficticio/brazo/v1/modelo-high.glb",
        "size_bytes": 209200,
        "checksum_sha256": "<sha-256>",
        "compression": null
      },
      {
        "lod": "LOW",
        "format": "GLB",
        "url": "/dev-assets/ficticio/brazo/v1/modelo-low.glb",
        "size_bytes": 21412,
        "checksum_sha256": "<sha-256>",
        "compression": "draco"
      }
    ]
  },
  "provenance": {
    "code": "<código>",
    "license": "[FICTICIO] Licencia de prueba",
    "license_url": "https://example.com/licencia-ficticia",
    "attribution": "[FICTICIO] Modelo de prueba sin valor anatómico."
  },
  "nodes": [
    {
      "node": "muscle_example_L",
      "structure_id": "<uuid>",
      "structure_code": "AL-000039",
      "structure_version": 1,
      "name": {
        "es": "[FICTICIO] Músculo de ejemplo A",
        "en": "[FICTITIOUS] Example muscle A",
        "la": "[FICTICIO] Musculus exempli A"
      },
      "type": "MUSCLE",
      "layer": "MUSCLES",
      "laterality": "LEFT",
      "systems": ["muscular"],
      "regions": ["arm"]
    }
  ],
  "is_fictitious": true
}
```

**Correspondencia de nodos (ADR 0015).** Los nombres se normalizan como hace GLTFLoader
(`PropertyBinding.sanitizeNodeName`: espacios a `_`, sin `[]\.:/`). Si dos nodos mapeados
están anidados, cada malla pertenece al más profundo. Los nodos izquierdo y derecho de una
estructura par son instancias de la misma estructura. Un nodo del manifiesto que no existe en
el archivo se anota en `missingNodes`. Una malla sin estructura es **contexto**: se ve y tapa lo
que hay detrás, pero no se puede seleccionar (`unmappedNodes`).

## Capas, disección y planos

- La capa de cada estructura viene del manifiesto (y este, del tipo de estructura o del valor
  que fije la edición).
- **Orden de disección por defecto** (propuesta **pendiente del revisor anatómico**): piel,
  tejido subcutáneo, fascia, músculos, tendones, estructuras linfáticas, venas, arterias,
  nervios, ligamentos, articulaciones, huesos y órganos. La profundidad real depende de la
  región; cada activo podrá definir su propio orden (`dissectionOrder`). Solo cuentan las
  capas presentes en el modelo.
- **Planos:** el sagital corta en X, el coronal en Z y el transversal en Y. Su posición va de −1
  a 1 dentro de la caja del modelo y por defecto conservan la mitad negativa del eje (derecha,
  posterior e inferior); «Conservar la otra mitad» la invierte. Se aplican como
  `clippingPlanes` de cada material (`renderer.localClippingEnabled`). El rayo descarta los
  impactos en la parte recortada y las etiquetas de esa parte se ocultan.
- **Por qué no se ve algo:** `hiddenReason` devuelve `hidden`, `layer`, `dissected`, `isolation`
  o `filter`. «Mostrar en el modelo» (`reveal`) quita solo lo que oculta esa estructura.

## Selección, resaltado y etiquetas

- **Prioridad del resaltado:** seleccionada > comparadas > bajo el puntero > relacionadas. Los
  colores no son la única pista: la selección se nombra en el panel y se anuncia en una región
  `aria-live`.
- **Rayo:** solo mallas visibles en todo su árbol, no fantasma, con opacidad mayor de 0,05 y en la
  parte conservada por los planos. La geometría de contexto visible tapa lo que hay detrás.
- **Paso del ratón:** como mucho un raycast por fotograma y solo con ratón, nunca en pantallas
  táctiles ni en el perfil bajo.
- **Etiquetas:** HTML sobre el lienzo, una por instancia (una estructura par tiene dos). Se
  recolocan en cada fotograma escribiendo directamente en el DOM. Con «Todas», se ocultan las
  que se solaparían con otra más cercana a la cámara. Son `aria-hidden`: el panel de selección
  ofrece el nombre accesible.

## Relaciones y ficha (Fase 4)

El panel derecho carga la ficha (`GET /api/v1/anatomy/structures/{id}/`) y las relaciones
(`.../relations/`) de la estructura seleccionada y las organiza con el mismo módulo que la
ficha completa del atlas ([ADR 0022](decisions/0022-ficha-por-tipo-a-partir-de-relaciones-tipadas.md)):
las secciones del tipo que tienen datos (origen, inserción, inervación, trayecto, territorio
motor...), función, aplicación clínica, el resto de relaciones por categoría y la bibliografía,
con un enlace a la ficha completa.

- Una estructura relacionada que está en el modelo se **selecciona en 3D** desde la ficha; las
  que no están enlazan con su ficha del atlas e indican «no está en este modelo».
- **Resaltar:** «Resaltar las relaciones en el modelo» colorea todas las relacionadas presentes
  según su categoría (funcional, estructural o topográfica) y `RelationshipRenderer` traza una
  guía desde la estructura de origen, instancia a instancia: cada lado de una estructura par se
  une con el mismo lado de la otra (o con la instancia más cercana si alguna no tiene lado), y
  la guía nunca cruza el plano medio entre los dos miembros. Cada sección con estructuras del modelo tiene su propio
  «Resaltar» (p. ej., solo el territorio motor de un nervio). Solo hay un resaltado activo.
- **Recorrido:** en nervios, plexos y vasos, «Ver el recorrido en el modelo» aísla la estructura
  con el resto translúcido (`isolate([id], 'ghost')`) y la encuadra; el texto del trayecto está
  en la sección «Trayecto».
- **Enlace profundo:** `/viewer/:assetId?estructura=<uuid>` selecciona y encuadra la estructura
  en cuanto el modelo tiene sus nodos; si no está en ese modelo, se avisa
  ([ADR 0023](decisions/0023-atlas-rutas-buscador-y-enlace-con-el-visor.md)).
- **Región actual:** la tarjeta del lienzo muestra la región del activo y enlaza con su página.
- **Árbol anatómico:** la pestaña «Estructuras» ofrece la vista Lista o Árbol (regiones del
  catálogo con las estructuras del modelo según su región principal).

## Escenas guiadas (Fase 5)

Cada paso de una lección, un recorrido o una disección guiada trae una **escena**: qué vista,
qué estructuras se encuadran, seleccionan, ocultan o aíslan, cuántas capas se retiran y qué
etiquetas se muestran ([ADR 0030](decisions/0030-escenas-de-los-pasos-y-guia-en-el-visor.md)).

- `sanitizeScene(valor)` (`src/scene.ts`) convierte lo recibido de la red en un `SceneState`
  válido: descarta claves desconocidas, identificadores mal formados y valores fuera de rango.
- `AnatomyViewer.applyScene(escena)` restablece el estado inicial del modelo (no parte del
  paso anterior), aplica la escena y devuelve las estructuras que no están en el modelo, para
  avisar de ello. Encuadra lo indicado en `focus` aunque esté oculto (encuadrar lo que se acaba
  de retirar tiene sentido) y respeta la preferencia de menos movimiento.
- La web (`apps/web/src/features/viewer/guide/`) mantiene la guía en el espacio de trabajo del
  visor: la pestaña «Guía» muestra el paso (texto, lo que se retira y se identifica, imagen),
  la dirección refleja `?paso=` y, con sesión, cada paso se guarda en el progreso.

## Visor del examen (Fase 6)

El laboratorio de evaluación usa el mismo núcleo en un visor propio
(`apps/web/src/features/assessments/components/QuizViewer.tsx`, cargado solo si hay preguntas
3D; [ADR 0040](decisions/0040-laboratorio-de-evaluacion.md)): **sin nombres** (etiquetas en
`none`, sin ficha ni árbol de estructuras), con el panel de capas para despejar el modelo. En el
**spotter**, el resaltado (`setSelection`) es la pregunta y se encuadra una vez por estación
(`frameStructures`); un clic no lo cambia. En la **identificación**, el clic (evento `pick`) es
la respuesta; al contestar, el modelo resalta la respuesta correcta. El modelo se carga una vez
por intento y se conserva entre preguntas.

## Visor de la app móvil (Fase 7)

La app reutiliza el mismo núcleo en una WebView
([ADR 0041](decisions/0041-visor-movil-en-webview-con-viewer-core.md),
[mediciones](performance/MOBILE_SPIKE.md)). El paquete `packages/viewer-bridge` tiene tres
piezas:

- **Página** (`src/page/`). Un único `viewer.html` con three.js, `viewer-core` y el decodificador
  Draco incluidos (WebAssembly en base64 con `LoadingManager`). La app lo copia a su carpeta de
  documentos y lo carga con `file://`.
  - Dibuja bajo demanda.
  - Solo lee archivos locales (el manifiesto y los GLB que la app ya descargó y comprobó).
  - Los ajustes (calidad y idioma) llegan antes de cargar la página.
- **Protocolo** (`src/protocol.ts`), en los dos sentidos, en un sobre con origen y versión. Los
  mensajes se validan al recibirlos: identificadores UUID, como mucho 100 por lista, y URL
  locales para los manifiestos.
  - Comandos de la app a la página: `load`, `select`, `setSelection`, `lockSelection`, `frame`,
    `frameAll`, `hide`, `show`, `showAll`, `isolate`, `clearIsolation`, `setLayerVisible`,
    `setLayerOpacity`, `setView`, `applyScene` y `resetAll`.
  - Eventos de la página a la app: `ready` (con soporte de WebGL), `state` (resumen del estado,
    solo cuando cambia), `pick`, `loaded`, `scene` (estructuras de la escena que no están en el
    modelo) y `error`.
- **Controlador** (`src/page/controller.ts`): traduce cada comando a la fachada del núcleo y
  publica sus eventos.
  - La **selección fijada** (`lockSelection`) sirve para el spotter y la identificación: tocar
    el modelo no la cambia, pero la página avisa de qué se tocó.

**Tacto.** `PointerInput` acepta una tolerancia de clic por tipo de puntero: 10 px en táctil,
para que un toque con algo de desplazamiento siga siendo un toque.

**Calidad.** En el móvil, LOW por defecto y MEDIUM si el usuario lo elige; HIGH no se ofrece.

**Fallos.** Si el sistema cierra el proceso web por falta de memoria, la app recarga la página y
vuelve a pedir el modelo.

## Cámara y teclado

camera-controls aporta rotación, zoom hacia el cursor y desplazamiento, con amortiguación. Al
cargar un modelo se ajustan los planos de recorte de la cámara y los límites de zoom a su
tamaño. Teclado en el lienzo (enfocable, `role="application"` con instrucciones):

| Tecla           | Acción                                  |
| --------------- | --------------------------------------- |
| Flechas         | Girar 10°                               |
| `+` / `=` / `−` | Acercar o alejar                        |
| `F`             | Encuadrar la selección                  |
| `Esc`           | Quitar la selección                     |
| Doble clic      | Encuadrar la estructura pulsada (ratón) |

La barra rápida del lienzo (panel inferior) acerca y aleja con `viewer.zoom(1 | -1)` (el mismo
paso que `+` y `−`), encuadra todo o la selección y cambia de vista anatómica.

Con `prefers-reduced-motion` (o si el usuario lo desactiva) no hay transiciones de cámara.

## Renderizado y rendimiento

- **Pintado bajo demanda** (`frameloop="demand"`): en reposo no se pinta, lo que ahorra
  batería en móviles. El núcleo emite `invalidate` cuando cambia algo visible y los controles
  avisan cuando se mueve la cámara.
- **Perfiles** (sección 18). **No son objetivos de FPS:** son configuraciones que se
  calibrarán con mediciones en dispositivos reales.

| Parámetro                   | LOW                 | MEDIUM              | HIGH                |
| --------------------------- | ------------------- | ------------------- | ------------------- |
| Densidad de píxeles máxima  | 1                   | 1,5                 | 2                   |
| Antialiasing                | No                  | Sí                  | Sí                  |
| Sombras (PCF)               | No                  | No                  | Sí                  |
| Nivel de detalle preferido  | LOW → MEDIUM → HIGH | MEDIUM → LOW → HIGH | HIGH → MEDIUM → LOW |
| Modelos en caché            | 2                   | 4                   | 6                   |
| Resaltado al pasar el ratón | No                  | Sí                  | Sí                  |

- **Perfil inicial:** la preferencia guardada del usuario, `?calidad=baja|media|alta` en la URL o
  lo que sugieren las pistas del dispositivo (memoria, núcleos, puntero táctil, ahorro de datos).
- **Calidad adaptativa:** si durante la interacción hay 3 ventanas seguidas de un segundo por
  debajo de 30 FPS, baja un nivel y lo anuncia. Nunca sube sola. Son **parámetros iniciales**
  que se calibrarán con el [protocolo de medición](performance/MEASUREMENT_PROTOCOL.md). Los FPS
  solo se miden en tramos continuos: con el pintado bajo demanda, el reposo no es lentitud.
- **Cambios de perfil:** la densidad de píxeles, las sombras, la caché y el resaltado se aplican
  al momento; el nivel de detalle, con «Cargar el nivel de detalle de esta calidad»; el
  antialiasing exige recrear el contexto WebGL, así que solo cambia tras una elección del usuario.
  El visor se vuelve a conectar al lienzo nuevo conservando el modelo, el estado y la vista.
- **Métricas** (panel «Rendimiento»): FPS, tiempo de fotograma, triángulos, llamadas de dibujo,
  geometría en memoria, memoria de JavaScript (Chromium), última carga, bytes descargados,
  respuesta de la API y errores de render, de contexto y de carga. «Medir el rendimiento» gira el
  modelo 360° durante 10 s y resume media, percentil 95 y peor fotograma. «Exportar las métricas»
  descarga un JSON con los datos del dispositivo para el protocolo de medición.
- **Optimización (sección 8.6):** carga progresiva y bajo demanda por activo, LOD, Draco
  (geometría), KTX2/Basis y Meshopt preparados, caché LRU, `dispose` de geometrías, materiales y
  texturas, perfiles y adaptación. Nunca se carga el cuerpo entero: cada activo es una región.

## Decodificadores y archivos de desarrollo

- **Decodificadores propios:** Draco y Basis se sirven desde `/decoders/` en el propio origen,
  sin CDN externa. En desarrollo los sirve el plugin `vite-plugins/viewerAssets.ts`. En el build
  se copian a `dist/decoders/` con su aviso de terceros y su licencia (Apache 2.0), y se eliminan
  las copias duplicadas que Three.js referencia con `import.meta.url`. Esas rutas no funcionan en
  desarrollo con pnpm: Vite devuelve la página de la aplicación.
- **`/dev-assets/`:** el plugin sirve `apps/web/dev-assets/` (el modelo ficticio) solo en el
  servidor de desarrollo y en `vite preview`. Nunca se copia al build y en producción
  `ANATOMY_ASSETS_BASE_URL` apunta a la CDN.

## Modelo geométrico ficticio

`tools/asset-pipeline` genera con Three.js y glTF Transform dos «miembros» simétricos de
primitivas: piel, fascia, dos músculos (el B, posterior y más fino, se añadió en la Fase 4 para
que el nervio inerve más de uno), dos huesos, articulación, nervio, arteria y vena por lado, más
un anillo sin mapear que hace de contexto. **No representa anatomía real.**

| Nivel | Tamaño   | Triángulos | Compresión |
| ----- | -------- | ---------- | ---------- |
| HIGH  | 204 KiB  | 22 432     | Ninguna    |
| LOW   | 20,9 KiB | 3690       | Draco      |

El generador es determinista: regenerar produce exactamente los mismos bytes, y una prueba lo
comprueba. Escribe los GLB en `apps/web/dev-assets/` y sus metadatos (tamaño, SHA-256 y nodos
mapeados) en `seed_fictitious_content`, que crea el activo, sus dos archivos y los 20 mapeos.
Los archivos conservan la ruta `ficticio/brazo/v1/`: son datos de desarrollo, se sirven con
`Cache-Control: no-cache` y, tras regenerarlos, hay que volver a crear los datos con
`seed_fictitious_content --reset` para que las sumas SHA-256 coincidan.

```bash
pnpm --filter @anatomy-lab/asset-tools generate:fictitious
```

```bash
pnpm --filter @anatomy-lab/asset-tools inspect apps/web/dev-assets/ficticio/brazo/v1/modelo-low.glb
```

`inspect` lista nodos, triángulos, extensiones, caja, tamaño y SHA-256 de cualquier GLB (con
Draco). Sirve para rellenar los metadatos de `AssetFile` y revisar los nombres de nodo antes de
aprobar un activo real.

## Cadena de producción de activos reales (pendiente de modelos con licencia)

Fuentes iniciales en evaluación: Z-Anatomy y BodyParts3D
([ADR 0026](decisions/0026-fuentes-de-activos-3d-y-preparacion-con-blender.md)). Incorporadas
después: BodyParts3D 4.0 (ADR 0033 y 0037), Z-Anatomy (ADR 0038) y el cuerpo femenino del Human
Reference Atlas (ADR 0039), cada una con su generador en `tools/asset-pipeline`.

1. Registro de procedencia aprobado ([LICENSING](LICENSING.md)), con las modificaciones y los
   permisos de redistribución: sin él no se importa nada.
2. Preparación en Blender (versión registrada): escala en metros, posición anatómica con la
   convención de ejes, nombres de nodo estables y optimización inicial de la malla.
3. Exportación a GLB por región y capa.
4. Optimización con glTF Transform: `weld`, `dedup`, `prune`, LOD con `simplify`, Draco o Meshopt
   y texturas KTX2.
5. Validación (glTF Validator e `inspect`) y comprobación de que cada nodo tiene estructura.
6. Subida al almacenamiento con ruta versionada, registro de `AssetFile` (tamaño y SHA-256) y
   mapeos verificados, con la revisión académica del mapeo
   ([ADR 0025](decisions/0025-proceso-de-revision-academica.md)).
7. Medición en los perfiles de referencia
   ([ADR 0027](decisions/0027-perfiles-de-referencia-y-objetivos-de-rendimiento.md)): mínimo, a
   30 FPS, y recomendado, a 60 FPS, sujetos a mediciones reproducibles.

## Accesibilidad

- Alternativa sin 3D: la lista y el árbol de estructuras (búsqueda y filtros) permiten
  seleccionar y consultar todo con teclado y lector de pantalla, y la ficha completa del atlas
  ofrece la misma información sin WebGL.
- Barra rápida con `role="toolbar"` y botones con nombre accesible; árbol con botones
  desplegables (`aria-expanded`).
- Lienzo enfocable con instrucciones (`aria-describedby`), teclado completo y foco visible.
- Anuncios `aria-live` de la selección, la comparación y los cambios automáticos de calidad.
- Pestañas con el patrón WAI-ARIA (flechas, Inicio y Fin).
- Movimiento reducido respetado. El color no es la única forma de transmitir información.

## Errores

| Situación                                 | Comportamiento                                                      |
| ----------------------------------------- | ------------------------------------------------------------------- |
| Sin WebGL                                 | No se monta el lienzo y se explica el motivo                        |
| Manifiesto inexistente o no publicado     | «Este modelo no existe o ya no está publicado»                      |
| Archivo ausente, HTTP, red o análisis     | Mensaje traducido por código (`LoadErrorCode`) y «Reintentar»       |
| Suma SHA-256 distinta                     | El modelo no se muestra (integridad)                                |
| Falla el nivel siguiente tras mostrar LOW | Se conserva el nivel visible y se informa del error                 |
| Pérdida del contexto WebGL                | Aviso; se cuenta en las métricas y el navegador intenta restaurarlo |
| Error al compilar un shader               | Se registra en consola y en las métricas                            |

## Pruebas

| Nivel        | Herramienta                           | Qué se prueba                                                                                                                                                                                                                                                                                                                                |
| ------------ | ------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Unitario     | Vitest (Node)                         | Los 18 componentes y la fachada sobre objetos reales de Three.js, sin WebGL y las escenas guiadas (102 pruebas, 99 % de sentencias)                                                                                                                                                                                                          |
| Componente   | Vitest + Testing Library (jsdom)      | Página del visor con el núcleo real y un lienzo simulado: paneles, selección, ficha compacta, enlace profundo, recorrido, árbol, barra rápida, guía de actividades (escena aplicada, paso en la dirección, progreso), capas, cortes, calidad, exportación, teclado y errores                                                                 |
| Activos      | Vitest (Node)                         | Modelo ficticio: nodos, convención de ejes, Draco, GLB versionados y metadatos coincidentes, regeneración idéntica                                                                                                                                                                                                                           |
| E2E          | Playwright con WebGL (SwiftShader)    | Carga progresiva con Draco, clic en el modelo, disección, relaciones, plano, etiquetas, búsqueda y métricas; calidad baja solo con LOW; primera demostración (13 pasos de la sección 25) del atlas al visor con `?estructura=`, guía de una disección (la escena retira la piel y la imagen cambia) y recorrido retomado en el paso guardado |
| Puente móvil | Vitest (Node, jsdom)                  | Protocolo (comandos y eventos válidos e inválidos, sobres, scripts) y controlador con un doble del núcleo: carga del manifiesto local, selección fijada, estado sin repeticiones, escenas y lo que falta (`packages/viewer-bridge`)                                                                                                          |
| App móvil    | Jest con una WebView simulada         | La app habla el protocolo con una página simulada: carga, selección, capas, recarga tras el cierre del proceso web, preguntas 3D y escenas de las actividades                                                                                                                                                                                |
| Dispositivo  | Maestro en el emulador y el simulador | Toques reales sobre el visor en Android e iOS: seleccionar, aislar, girar y abrir la ficha, y memoria con el visor abierto ([ADR 0044](decisions/0044-pruebas-de-la-app-en-android-e-ios.md))                                                                                                                                                |
| Rendimiento  | Protocolo en dispositivos reales      | [MEASUREMENT_PROTOCOL](performance/MEASUREMENT_PROTOCOL.md)                                                                                                                                                                                                                                                                                  |

## Limitaciones conocidas

- **Cortes huecos:** los planos no dibujan tapas en la sección, así que se ve el interior.
- **Etiquetas sin oclusión:** las de estructuras internas se muestran aunque las tape otra.
- **Ficha sobre el lienzo entre 1024 y 1279 px:** en esa anchura la ficha se superpone y
  puede tapar parte del modelo (desde 1280 px ocupa su propia columna). Se puede desplazar la
  cámara o quitar la selección.
- **El lienzo cambia de ancho al abrir la ficha (desde 1280 px):** la cámara conserva su
  distancia, así que el modelo se ve más estrecho hasta que se vuelve a encuadrar.
- **El enlace profundo es de ida:** seleccionar otra estructura no cambia la dirección.
- **KTX2 sin probar con un modelo real:** está configurado, pero el modelo ficticio no tiene
  texturas.
- **Aviso de dependencia:** React Three Fiber 9.8 usa `THREE.Clock`, que Three.js r187 marca como
  obsoleto (aviso en consola, sin efecto). Desaparecerá cuando R3F lo actualice.
- **Sin caché persistente en la web:** la web no guarda modelos sin conexión (IndexedDB o
  service worker). La app móvil sí: tiene paquetes descargados y una caché de modelos (ADR 0043).
- **Móvil nativo:** el visor de la app es el núcleo en una WebView. React Three Fiber para
  navegador no funciona en React Native (sin `Worker` para Draco, entre otras cosas), y nada
  justifica Unity (ADR 0041).

## Cuestiones abiertas

1. **Revisor anatómico:** orden de disección por región y capas de cada tipo de estructura.
2. **Modelos con licencia** para sustituir al ficticio (bloquea la cadena de activos reales).
3. **Dispositivos de referencia** para calibrar los perfiles y la calidad adaptativa.
