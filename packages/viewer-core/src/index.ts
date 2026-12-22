/**
 * @anatomy-lab/viewer-core: núcleo del visor 3D de ANATOMY LAB 3D.
 *
 * Three.js sin React (sección 8.4): cada componente es independiente y se prueba en Node.
 * La web lo monta con React Three Fiber; el móvil podrá reutilizarlo (Fase 8).
 */
export {
  AnatomyViewer,
  type AnatomyViewerOptions,
  type BenchmarkResult,
  type LoadManifestOptions,
  type MetricsReport,
  type ViewerAttachment,
  type ViewerEvents,
} from './AnatomyViewer';
export { Emitter } from './emitter';
export {
  DEFAULT_DISSECTION_ORDER,
  isLayer,
  LAYERS,
  type Layer,
  type LayerKey,
  UNASSIGNED,
} from './layers';
export { type HighlightStyle, MaterialStates } from './materials';
export {
  IDLE_GAP_MS,
  type FrameSummary,
  type LoadRecord,
  MetricsCollector,
  type MetricsSnapshot,
  type RendererStats,
  summarizeFrames,
  WINDOW_MS,
} from './metrics';
export {
  ADAPTIVE_QUALITY_DEFAULTS,
  AdaptiveQuality,
  chooseFile,
  detectQuality,
  type DeviceHints,
  higherQuality,
  type LevelOfDetail,
  lowerQuality,
  QUALITY_PROFILES,
  type QualityName,
  type QualityProfile,
} from './quality';
export {
  DEFAULT_PLANE,
  initialState,
  type LayerState,
  type LoadedAsset,
  type ViewerState,
  type ViewerStatus,
  ViewerStore,
} from './store';
export type {
  CameraView,
  IsolationMode,
  LabelsMode,
  Laterality,
  Locale,
  ManifestFile,
  ManifestNode,
  PlaneAxis,
  PlaneSettings,
  RelatedItem,
  RelationCategory,
  StructureEntry,
  TrilingualName,
  ViewerManifest,
} from './types';
export { AnnotationManager, type LabelPosition } from './managers/AnnotationManager';
export { BenchmarkRunner, MIN_BENCHMARK_MS } from './managers/BenchmarkRunner';
export {
  CameraManager,
  computeView,
  type ControlsAdapter,
  type LookAt,
  VIEW_DIRECTIONS,
} from './managers/CameraManager';
export { DissectionController } from './managers/DissectionController';
export {
  COMPARE_STYLES,
  HighlightManager,
  HOVER_STYLE,
  RELATED_STYLES,
  SELECTED_STYLE,
} from './managers/HighlightManager';
export { LightingManager } from './managers/LightingManager';
export {
  disposeObject,
  estimateMemory,
  type MemoryEstimate,
  ModelCache,
} from './managers/ModelCache';
export {
  type GltfParser,
  LoadError,
  type LoadErrorCode,
  type LoadedModel,
  type LoadOptions,
  type LoadProgress,
  ModelLoader,
  type ModelLoaderOptions,
} from './managers/ModelLoader';
export { ModelRegistry } from './managers/ModelRegistry';
export {
  CLICK_TOLERANCE_PX,
  PointerInput,
  TOUCH_CLICK_TOLERANCE_PX,
  type PointerInputHandlers,
} from './managers/PointerInput';
export { type PickResult, RaycastManager } from './managers/RaycastManager';
export { RelationshipRenderer } from './managers/RelationshipRenderer';
export {
  type RendererLike,
  RendererManager,
  type ShaderErrorHandler,
  VIEWER_BACKGROUND,
} from './managers/RendererManager';
export { SceneManager } from './managers/SceneManager';
export { SelectionManager } from './managers/SelectionManager';
export {
  GHOST_OPACITY,
  PICKABLE_OPACITY,
  TransparencyController,
} from './managers/TransparencyController';
export {
  type HiddenReason,
  type StructureFilter,
  VisibilityController,
} from './managers/VisibilityController';
export { sanitizeScene, type SceneState, sceneStructureIds } from './scene';
export { isLine, isMesh, isTexture, materialsOf } from './three-utils';
export { createCameraControls } from './adapters/cameraControls';
export { type BrowserGltfParser, createGltfParser, type GltfParserOptions } from './adapters/gltf';
