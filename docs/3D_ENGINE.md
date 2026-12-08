# Motor 3D anatómico

> **Borrador para la Fase 3.** El visor no está implementado. Desde la Fase 2 existen los
> datos que consumirá: capas, activos, mapeo de nodos con lateralidad y manifiestos
> (sección [Manifiestos](#manifiestos)). Three.js, React Three Fiber y Drei se instalarán al
> empezar la Fase 3 (hoy no hay dependencias 3D en el proyecto).

## Requisitos

**Formatos:** GLB/glTF con geometrías, materiales, texturas, animaciones, metadatos e
identificadores de nodos; Draco o Meshopt y KTX2 cuando corresponda.

**Funciones obligatorias (20):** rotación 360°, zoom, desplazamiento de cámara, selección
individual, resaltado, ocultar, mostrar, aislar, transparencia, capas anatómicas,
disección virtual, etiquetas, relaciones anatómicas, búsqueda, cámara configurable, vistas
anatómicas predefinidas, planos anatómicos, comparación de estructuras, exploración por
regiones y exploración por sistemas.

**Capas (13):** piel, tejido subcutáneo, fascia, músculos, tendones, ligamentos, huesos,
articulaciones, nervios, arterias, venas, órganos y estructuras linfáticas.

**Reglas:** el visor está separado de los componentes generales de React; cada componente
es independiente y testeable; ocultar un objeto no es eliminar tejido de una geometría;
nunca se carga el cuerpo entero de una vez; el fondo del visor es oscuro en ambos temas.

## Arquitectura propuesta

```mermaid
flowchart TB
  subgraph React[apps/web: features/viewer]
    UI[Paneles: sistemas, regiones, árbol, capas,<br/>ficha, herramientas]
    CV[Canvas de React Three Fiber + Drei]
  end
  subgraph Core[packages/viewer-core: TypeScript + Three.js, sin React]
    AV[AnatomyViewer<br/>fachada y eventos]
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
  end
  API[(API /api/v1/anatomy)]
  CDN[(CDN: GLB y manifiestos)]

  UI -- comandos --> AV
  AV -- eventos: selección, carga, errores --> UI
  CV -- escena, cámara, renderer --> AV
  ML --> CDN
  UI -- fichas y relaciones --> API
```

- **`packages/viewer-core`** (propuesta): TypeScript puro sobre Three.js. Contiene el
  estado y la lógica del visor y se prueba sin navegador.
- **React Three Fiber** crea el lienzo, la escena y el bucle de render; **Drei** aporta
  controles de cámara, etiquetas HTML y utilidades. Los componentes de React solo traducen
  la interfaz a comandos de `AnatomyViewer` y muestran sus eventos.
- El estado de la interfaz (estructura seleccionada, capas activas) vive en un store de
  Zustand del visor; los datos anatómicos llegan con TanStack Query.

| Componente               | Responsabilidad                                                                                               |
| ------------------------ | ------------------------------------------------------------------------------------------------------------- |
| `AnatomyViewer`          | Fachada: inicializa los gestores, expone comandos y emite eventos                                             |
| `SceneManager`           | Grupos por región y capa, añadir y retirar modelos, liberar memoria                                           |
| `CameraManager`          | Cámara configurable, vistas predefinidas (anterior, posterior, lateral, superior...), encuadre de estructuras |
| `LightingManager`        | Iluminación según el perfil gráfico                                                                           |
| `RendererManager`        | Parámetros del renderer según el perfil, planos de corte, métricas (`renderer.info`)                          |
| `ModelLoader`            | GLTFLoader con Draco, Meshopt y KTX2; carga progresiva y bajo demanda                                         |
| `ModelCache`             | Caché en memoria (LRU) y del navegador; preparada para el modo sin conexión                                   |
| `ModelRegistry`          | Índice nodo ↔ estructura a partir del manifiesto                                                              |
| `SelectionManager`       | Selección individual y múltiple (comparación); traduce nodo → estructura                                      |
| `RaycastManager`         | Intersección puntero/rayo con la escena, respetando visibilidad y capas                                       |
| `HighlightManager`       | Resaltado (contorno o emisivo) sin modificar los materiales originales                                        |
| `VisibilityController`   | Ocultar, mostrar y aislar estructuras                                                                         |
| `TransparencyController` | Transparencia por estructura o por capa                                                                       |
| `DissectionController`   | Retirada progresiva de capas de superficial a profunda                                                        |
| `RelationshipRenderer`   | Resalta estructuras relacionadas y dibuja recorridos (inervación, irrigación)                                 |
| `AnnotationManager`      | Etiquetas y anotaciones ancladas a estructuras                                                                |

## Manifiestos

**Implementado en la Fase 2.** `GET /api/v1/anatomy/assets/{id}/manifest/` genera el
manifiesto desde la base de datos (`asset_structure_map`); nunca se escribe a mano. Solo
incluye nodos **verificados** de estructuras **publicadas**. El nombre del nodo de Blender
no es la identidad de la estructura (ADR 0015). Ejemplo con datos ficticios:

```json
{
  "manifest_version": 1,
  "asset": {
    "id": "<uuid>",
    "title": "[FICTICIO] Modelo de ejemplo del brazo",
    "version": "1.0.0",
    "region": "arm",
    "layer": "MUSCLES",
    "lods": ["HIGH"],
    "files": [
      {
        "lod": "HIGH",
        "format": "GLB",
        "url": "<ANATOMY_ASSETS_BASE_URL>/ficticio/brazo/v1/modelo-high.glb",
        "size_bytes": null,
        "checksum_sha256": null,
        "compression": null
      }
    ]
  },
  "provenance": {
    "code": "PRV-0005",
    "license": "[FICTICIO] Licencia de prueba",
    "license_url": "https://example.com/licencia-ficticia",
    "attribution": "[FICTICIO] Modelo de prueba sin valor anatómico."
  },
  "nodes": [
    {
      "node": "muscle_example_L",
      "structure_id": "<uuid>",
      "structure_code": "AL-000005",
      "structure_version": 1,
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

Los nodos izquierdo y derecho de una estructura par apuntan a la misma estructura, con
`laterality` distinta. La atribución de la licencia acompaña siempre al activo.

Si un nodo del GLB no figura en el manifiesto, no es seleccionable y se registra como
error de correspondencia.

## Capas y disección

- Cada nodo pertenece a una de las 13 capas (según el tipo de la estructura y el manifiesto).
- La disección retira capas de forma progresiva, de superficial a profunda, usando el orden
  de capas y las relaciones `SUPERFICIAL_TO`/`DEEP_TO` cuando existan.
- Ocultar es un estado de visibilidad; cortar usa planos de recorte del renderer (planos
  sagital, coronal y transversal). Ninguna operación modifica la geometría original.

## Rendimiento

Perfiles gráficos **LOW**, **MEDIUM** y **HIGH**. Parámetros previstos: límite de densidad
de píxeles, antialiasing, sombras, resolución de texturas KTX2, nivel de LOD, número de
cargas simultáneas y efectos de posprocesado. El perfil inicial se elige por capacidades
del dispositivo y el usuario puede cambiarlo.

- No se fijarán objetivos de FPS sin medirlos en dispositivos reales (sección 18).
- Métricas que se registrarán: FPS, tiempo de carga, memoria, peso de archivos, tiempo de
  respuesta de la API y errores de renderizado.
- Carga por regiones y capas bajo demanda, LOD, compresión de geometría y texturas, caché
  HTTP con rutas versionadas en la CDN y liberación explícita (`dispose`) de geometrías,
  materiales y texturas al descargar una región.

## Cadena de producción de activos (propuesta)

1. Registro de procedencia aprobado ([LICENSING](LICENSING.md)): sin él no se importa nada.
2. Limpieza en Blender (escala, orientación en posición anatómica, nombres de nodos).
3. Exportación a GLB por región y capa.
4. Optimización con glTF Transform: deduplicación, simplificación por LOD, Meshopt o Draco
   y texturas KTX2.
5. Validación con glTF Validator y comprobación de que cada nodo tiene estructura.
6. Generación del manifiesto, subida al almacenamiento S3 compatible con ruta versionada y
   registro del activo.

Los archivos fuente (`.blend`) no se guardan en git (`assets/anatomy/**/source/` está
ignorado); los binarios publicados se sirven desde la CDN.

## Accesibilidad del visor

- Alternativa sin 3D: árbol de estructuras y fichas navegables con teclado y lector de
  pantalla.
- Controles de teclado para rotar, acercar y recorrer estructuras; anuncio de la selección
  en una región `aria-live`.
- Con `prefers-reduced-motion`, sin animaciones de cámara.

## Pruebas

| Nivel       | Herramienta                             | Qué se prueba                                                                                                      |
| ----------- | --------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Unitario    | Vitest                                  | Gestores de `viewer-core` sobre objetos de Three.js sin WebGL (registro, selección, visibilidad, capas, disección) |
| Componente  | Vitest y el renderer de pruebas de R3F  | Integración de los paneles con el visor                                                                            |
| Visual      | Playwright                              | Capturas de escenas de referencia con cámara fija                                                                  |
| Rendimiento | Protocolo manual en dispositivos reales | Métricas de la sección anterior por perfil                                                                         |

## Móvil

No se asume que React Three Fiber para navegador funcione en React Native. La tecnología
del visor móvil se decidirá con un spike comparativo al inicio de la Fase 7
([apps/mobile](../apps/mobile/README.md)).

## Cuestiones abiertas

1. Confirmar `packages/viewer-core` (propuesta A7 del [análisis inicial](architecture/PHASE_0_ANALYSIS.md)).
2. Fuentes de modelos y su licencia (bloquea la cadena de activos).
3. Dispositivos de referencia para las mediciones de rendimiento.
