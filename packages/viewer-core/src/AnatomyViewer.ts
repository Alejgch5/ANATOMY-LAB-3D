import type { PerspectiveCamera, Scene, Vector2 } from 'three';

import { Emitter } from './emitter';
import { DEFAULT_DISSECTION_ORDER, LAYERS, type Layer, type LayerKey, UNASSIGNED } from './layers';
import { MaterialStates } from './materials';
import { type FrameSummary, type MetricsSnapshot, MetricsCollector } from './metrics';
import {
  AdaptiveQuality,
  chooseFile,
  lowerQuality,
  QUALITY_PROFILES,
  type QualityName,
  type QualityProfile,
} from './quality';
import {
  DEFAULT_PLANE,
  initialState,
  type LayerState,
  type ViewerState,
  ViewerStore,
} from './store';
import { type SceneState, sceneStructureIds } from './scene';
import { isMesh, materialsOf } from './three-utils';
import type {
  CameraView,
  IsolationMode,
  LabelsMode,
  Laterality,
  Locale,
  ManifestFile,
  PlaneAxis,
  PlaneSettings,
  RelatedItem,
  ViewerManifest,
} from './types';
import { AnnotationManager, type LabelPosition } from './managers/AnnotationManager';
import { BenchmarkRunner } from './managers/BenchmarkRunner';
import { CameraManager, type ControlsAdapter, type LookAt } from './managers/CameraManager';
import { DissectionController } from './managers/DissectionController';
import { HighlightManager } from './managers/HighlightManager';
import { LightingManager } from './managers/LightingManager';
import { estimateMemory, type MemoryEstimate, ModelCache } from './managers/ModelCache';
import { type GltfParser, LoadError, type LoadedModel, ModelLoader } from './managers/ModelLoader';
import { ModelRegistry } from './managers/ModelRegistry';
import { PointerInput } from './managers/PointerInput';
import { RaycastManager } from './managers/RaycastManager';
import { RelationshipRenderer } from './managers/RelationshipRenderer';
import { type RendererLike, RendererManager } from './managers/RendererManager';
import { SceneManager } from './managers/SceneManager';
import { SelectionManager } from './managers/SelectionManager';
import { TransparencyController } from './managers/TransparencyController';
import {
  type HiddenReason,
  type StructureFilter,
  VisibilityController,
} from './managers/VisibilityController';

const PLANE_AXES: readonly PlaneAxis[] = ['SAGITTAL', 'CORONAL', 'TRANSVERSE'];
const MAX_BENCHMARKS = 5;

export interface ViewerEvents extends Record<string, unknown> {
  /** Estructura pulsada en el modelo (null = clic en el vacío) y lateralidad del nodo. */
  pick: { structureId: string | null; additive: boolean; laterality: Laterality | null };
  error: LoadError;
  loaded: { url: string; lod: string; fromCache: boolean };
  /** Hay que pintar otro fotograma (pintado bajo demanda). */
  invalidate: undefined;
  /** Fotograma actualizado (cámara incluida): p. ej., para recolocar las etiquetas HTML. */
  frame: undefined;
  qualitychange: { from: QualityName; to: QualityName; automatic: boolean };
}

export interface ViewerAttachment {
  renderer: RendererLike;
  scene: Scene;
  camera: PerspectiveCamera;
  /** Elemento que recibe el puntero (el lienzo). */
  domElement: HTMLElement;
  /** Crea los controles de cámara (camera-controls en la web). */
  createControls?: (camera: PerspectiveCamera, domElement: HTMLElement) => ControlsAdapter;
  devicePixelRatio?: number;
}

export interface AnatomyViewerOptions {
  parser: GltfParser;
  quality?: QualityName;
  locale?: Locale;
  reducedMotion?: boolean;
  fetch?: typeof fetch;
  now?: () => number;
  digest?: (data: ArrayBuffer) => Promise<string>;
  /** Orden de disección del activo; si falta, el orden por defecto (propuesta). */
  dissectionOrder?: readonly Layer[];
}

export interface LoadManifestOptions {
  /** Muestra primero el nivel LOW y después el preferido por el perfil. */
  progressive?: boolean;
  signal?: AbortSignal;
}

export interface BenchmarkResult extends FrameSummary {
  quality: QualityName;
  lod: string | null;
  drawCalls: number;
  triangles: number;
}

export interface MetricsReport {
  generatedAt: string;
  quality: QualityName;
  autoQuality: boolean;
  asset: {
    id: string;
    title: string;
    version: string;
    lod: string | null;
    fictitious: boolean;
  } | null;
  metrics: MetricsSnapshot;
  benchmarks: BenchmarkResult[];
  context: Record<string, unknown>;
}

function isModelFile(file: ManifestFile): boolean {
  return Boolean(file.url) && (file.format === 'GLB' || file.format === 'GLTF');
}

/**
 * Fachada del visor: conecta los 16 componentes, expone comandos y un estado observable.
 * No depende de React: la interfaz se suscribe a ``store`` y llama a los comandos.
 */
export class AnatomyViewer {
  readonly store: ViewerStore;
  readonly events = new Emitter<ViewerEvents>();
  readonly metrics = new MetricsCollector();
  readonly scene = new SceneManager();
  readonly lighting = new LightingManager();
  readonly renderer: RendererManager;
  readonly registry = new ModelRegistry();
  readonly materials = new MaterialStates();
  readonly transparency: TransparencyController;
  readonly visibility: VisibilityController;
  readonly highlight: HighlightManager;
  readonly selection: SelectionManager;
  readonly raycast: RaycastManager;
  readonly dissection: DissectionController;
  readonly relationships: RelationshipRenderer;
  readonly annotations: AnnotationManager;
  readonly loader: ModelLoader;
  readonly cache: ModelCache;

  private cameraManager: CameraManager | null = null;
  private attachment: ViewerAttachment | null = null;
  private manifest: ViewerManifest | null = null;
  private currentModel: LoadedModel | null = null;
  private memory: MemoryEstimate | null = null;
  private savedView: LookAt | null = null;
  private loadToken = 0;
  private loadAbort: AbortController | null = null;
  private input: PointerInput | null = null;
  private hoverRequest: Vector2 | null = null;
  private readonly benchmark = new BenchmarkRunner();
  private readonly benchmarks: BenchmarkResult[] = [];
  private readonly adaptive = new AdaptiveQuality();
  private shadowsEnabled = false;
  private unsubscribeControls: (() => void) | null = null;
  private reducedMotion: boolean;
  private readonly dissectionOrder: readonly Layer[];
  private readonly now: () => number;

  constructor(options: AnatomyViewerOptions) {
    const quality = options.quality ?? 'MEDIUM';
    this.store = new ViewerStore(initialState(quality));
    this.now = options.now ?? (() => performance.now());
    this.reducedMotion = options.reducedMotion ?? false;
    this.dissectionOrder = options.dissectionOrder ?? DEFAULT_DISSECTION_ORDER;
    this.renderer = new RendererManager(this.metrics);
    this.transparency = new TransparencyController(this.registry, this.materials);
    this.visibility = new VisibilityController(this.registry, this.transparency);
    this.highlight = new HighlightManager(this.materials);
    this.selection = new SelectionManager((ids) => {
      this.highlight.setSelection(ids);
      this.store.update({ selection: [...ids] });
    });
    this.dissection = new DissectionController(this.visibility, this.materials);
    this.raycast = new RaycastManager(
      this.registry,
      this.transparency,
      () => this.dissection.planes,
    );
    this.relationships = new RelationshipRenderer(this.registry, this.highlight);
    this.annotations = new AnnotationManager(
      this.registry,
      this.visibility,
      () => this.selection.selection,
      () => this.dissection.planes,
    );
    this.annotations.setLocale(options.locale ?? 'es');
    this.loader = new ModelLoader({
      parser: options.parser,
      ...(options.fetch ? { fetch: options.fetch } : {}),
      ...(options.now ? { now: options.now } : {}),
      ...(options.digest ? { digest: options.digest } : {}),
    });
    this.cache = new ModelCache(QUALITY_PROFILES[quality].cacheEntries);
    this.lighting.applyQuality(QUALITY_PROFILES[quality]);
    // Cualquier cambio de estado puede cambiar la imagen.
    this.store.subscribe(() => this.invalidate());
  }

  get state(): ViewerState {
    return this.store.getSnapshot();
  }

  get quality(): QualityName {
    return this.store.getSnapshot().quality;
  }

  get camera(): CameraManager | null {
    return this.cameraManager;
  }

  // --- Ciclo de vida -------------------------------------------------------------------------

  attach(attachment: ViewerAttachment): void {
    this.detach();
    this.attachment = attachment;
    this.scene.attach(attachment.scene);
    this.lighting.attach(attachment.scene);
    attachment.scene.add(this.relationships.group);
    this.renderer.attach(attachment.renderer, attachment.scene);
    this.applyProfile(QUALITY_PROFILES[this.quality]);
    const camera = new CameraManager(attachment.camera, this.reducedMotion);
    camera.setFov(this.store.getSnapshot().fov);
    if (attachment.createControls) {
      camera.setControls(attachment.createControls(attachment.camera, attachment.domElement));
    }
    this.cameraManager = camera;
    this.unsubscribeControls = camera.onChange(() => this.invalidate());
    this.input = new PointerInput(attachment.domElement, {
      click: (ndc, additive) => {
        this.pickAt(ndc, additive);
      },
      hover: (ndc) => {
        if (!ndc) {
          this.hoverRequest = null;
          this.setHovered(null);
        } else if (QUALITY_PROFILES[this.quality].hover) {
          this.hoverRequest = ndc; // un raycast como máximo por fotograma, en update()
          this.invalidate();
        }
      },
      doubleClick: (ndc) => {
        const hit = this.raycast.pick(ndc, attachment.camera);
        if (hit) void this.frameStructures([hit.structureId]);
      },
      blocked: () => this.benchmark.running,
    });
    if (this.scene.model) {
      const box = this.scene.modelBox();
      camera.adaptTo(box);
      if (this.savedView) void camera.restoreView(this.savedView);
      else void camera.setView('ANTERIOR', box, false);
    }
    this.savedView = null;
    this.invalidate();
  }

  /** Desconecta el lienzo; el modelo y el estado se conservan para volver a conectarlo. */
  detach(): void {
    const attachment = this.attachment;
    if (!attachment) return;
    this.cancelBenchmark();
    this.savedView = this.cameraManager?.saveView() ?? null;
    this.input?.dispose();
    this.input = null;
    this.unsubscribeControls?.();
    this.unsubscribeControls = null;
    this.cameraManager?.dispose();
    this.cameraManager = null;
    this.renderer.detach();
    this.relationships.group.removeFromParent();
    this.lighting.detach();
    this.scene.detach();
    this.attachment = null;
    this.hoverRequest = null;
  }

  /** Libera todo: modelos en caché, materiales clonados, decodificadores y escuchas. */
  dispose(): void {
    this.loadToken += 1;
    this.loadAbort?.abort();
    this.detach();
    this.unloadModel();
    this.cache.clear();
    this.loader.dispose();
    this.lighting.dispose();
    this.events.clear();
  }

  /** Llamar en cada fotograma (useFrame en R3F). Devuelve true si la cámara sigue moviéndose. */
  update(delta: number): boolean {
    const now = this.now();
    this.renderer.beginFrame();
    const windowFps = this.metrics.recordFrame(now);
    if (windowFps !== null && !this.benchmark.running) this.observeFps(windowFps);
    const moved = this.cameraManager?.update(delta) ?? false;
    if (this.hoverRequest && this.attachment) {
      const ndc = this.hoverRequest;
      this.hoverRequest = null;
      this.setHovered(this.raycast.pick(ndc, this.attachment.camera)?.structureId ?? null);
    }
    if (this.benchmark.running) {
      const rotation = this.benchmark.step(now);
      if (rotation !== null) {
        this.cameraManager?.orbit(rotation);
        this.invalidate();
      }
    }
    if (moved) this.invalidate();
    this.events.emit('frame', undefined);
    return moved;
  }

  private invalidate(): void {
    this.events.emit('invalidate', undefined);
  }

  // --- Carga ---------------------------------------------------------------------------------

  /**
   * Carga el activo de un manifiesto. Con ``progressive`` muestra primero el nivel LOW y
   * después lo sustituye por el preferido (carga progresiva, sección 8.6). Si es el mismo
   * activo con otro nivel de detalle, el estado de la interfaz se conserva.
   */
  async loadManifest(manifest: ViewerManifest, options: LoadManifestOptions = {}): Promise<void> {
    const token = ++this.loadToken;
    this.loadAbort?.abort();
    const controller = new AbortController();
    this.loadAbort = controller;
    if (options.signal?.aborted) controller.abort();
    options.signal?.addEventListener('abort', () => controller.abort(), { once: true });

    const preferred = chooseFile(manifest.asset.files, QUALITY_PROFILES[this.quality]);
    if (!preferred) {
      this.fail(new LoadError('missing-url', 'El activo no tiene archivos glTF disponibles.'));
      return;
    }
    const sameAsset = this.manifest?.asset.id === manifest.asset.id && this.currentModel !== null;
    if (!sameAsset) this.unloadModel();
    this.manifest = manifest;
    this.store.update({
      status: 'loading',
      progress: 0,
      error: null,
      asset: {
        id: manifest.asset.id,
        title: manifest.asset.title,
        version: manifest.asset.version,
        lod: this.currentModel?.lod ?? null,
        fictitious: manifest.is_fictitious,
        license: manifest.provenance.license,
        licenseUrl: manifest.provenance.license_url,
        attribution: manifest.provenance.attribution,
      },
    });
    const low =
      options.progressive && !sameAsset
        ? manifest.asset.files.find(
            (file) => file.lod === 'LOW' && file !== preferred && isModelFile(file),
          )
        : undefined;
    const steps = low ? [low, preferred] : [preferred];
    try {
      for (const [index, file] of steps.entries()) {
        const model = await this.fetchModel(
          file,
          (fraction) => {
            if (token === this.loadToken)
              this.store.update({ progress: (index + fraction) / steps.length });
          },
          controller.signal,
        );
        if (token !== this.loadToken) return; // otra carga empezó mientras tanto
        this.showModel(manifest, model, sameAsset || index > 0);
      }
      this.store.update({ status: 'ready', progress: 1 });
    } catch (error) {
      if (token !== this.loadToken) return;
      // Un fallo inesperado al preparar el modelo no debe dejarlo a medias en la escena.
      if (!(error instanceof LoadError)) this.unloadModel();
      const loadError =
        error instanceof LoadError
          ? error
          : new LoadError('parse', 'No se pudo preparar el modelo.');
      if (loadError.code === 'aborted') {
        this.store.update({ status: this.currentModel ? 'ready' : 'idle', progress: 0 });
        return;
      }
      this.fail(loadError);
    } finally {
      if (this.loadAbort === controller) this.loadAbort = null;
    }
  }

  private async fetchModel(
    file: ManifestFile,
    onFraction: (fraction: number) => void,
    signal: AbortSignal,
  ): Promise<LoadedModel> {
    const url = file.url ?? '';
    const cached = this.cache.get(url);
    if (cached) {
      onFraction(1);
      this.metrics.recordLoad({
        url,
        bytes: cached.bytes,
        durationMs: 0,
        fromCache: true,
        lod: cached.lod,
      });
      this.events.emit('loaded', { url, lod: cached.lod, fromCache: true });
      return { ...cached, durationMs: 0, fromCache: true };
    }
    const model = await this.loader.load(file, {
      signal,
      onProgress: ({ loaded, total }) => {
        const size = total ?? file.size_bytes;
        if (size) onFraction(Math.min(1, loaded / size));
      },
    });
    this.cache.set(model);
    this.metrics.recordLoad({
      url,
      bytes: model.bytes,
      durationMs: model.durationMs,
      fromCache: false,
      lod: model.lod,
    });
    this.events.emit('loaded', { url, lod: model.lod, fromCache: false });
    return model;
  }

  /** Coloca un modelo en la escena; con ``keepState`` conserva capas, selección, cortes... */
  private showModel(manifest: ViewerManifest, model: LoadedModel, keepState: boolean): void {
    const selection = keepState ? [...this.selection.selection] : [];
    const related = keepState ? this.store.getSnapshot().related : null;
    this.materials.reset();
    this.scene.clear();
    if (!keepState) this.resetInteraction();
    this.scene.setModel(model.scene);
    this.currentModel = model;
    this.memory = estimateMemory(model.scene);
    this.cache.prune();
    this.registry.build(manifest, model.scene);
    for (const id of this.registry.ids()) this.materials.register(id, this.registry.meshesOf(id));
    this.materials.registerContext(this.registry.contextMeshes());
    this.applyShadows(QUALITY_PROFILES[this.quality].shadows, true);

    const box = this.scene.modelBox();
    this.lighting.fitTo(box);
    if (!keepState) this.dissection.configure(this.registry.presentLayers(), this.dissectionOrder);
    this.dissection.setBox(box);
    this.annotations.rebuildAnchors();
    this.transparency.apply();
    this.visibility.apply();
    this.selection.set(selection.filter((id) => this.registry.has(id)));
    this.highlight.setSelection(this.selection.selection);
    if (related && this.registry.has(related.sourceId)) {
      this.relationships.show(related.sourceId, related.items);
    }

    const asset = this.store.getSnapshot().asset;
    this.store.update({
      structures: this.registry.structures,
      layers: this.layerStates(),
      dissectionSteps: [...this.dissection.dissectionSteps],
      dissectionLevel: this.dissection.level,
      missingNodes: [...this.registry.missingNodes],
      unmappedNodes: [...this.registry.unmappedNodes],
      selection: [...this.selection.selection],
      lodPending: this.isLodPending(),
      ...(asset ? { asset: { ...asset, lod: model.lod } } : {}),
    });
    if (this.cameraManager) {
      this.cameraManager.adaptTo(box);
      if (!keepState) void this.cameraManager.setView('ANTERIOR', box, false);
    }
  }

  /** Quita el modelo de la escena (puede seguir en caché) y devuelve sus materiales. */
  private unloadModel(): void {
    this.materials.reset();
    this.scene.clear();
    this.registry.clear();
    this.currentModel = null;
    this.memory = null;
    this.resetInteraction();
    this.cache.prune();
    this.store.update({
      structures: [],
      layers: [],
      missingNodes: [],
      unmappedNodes: [],
      lodPending: false,
    });
  }

  private resetInteraction(): void {
    this.transparency.reset();
    this.visibility.reset();
    this.dissection.reset();
    this.highlight.reset();
    this.relationships.clear();
    this.selection.clear();
    this.adaptive.reset();
    this.store.update({
      hidden: [],
      isolated: null,
      isolationMode: 'hide',
      hovered: null,
      related: null,
      planes: { SAGITTAL: DEFAULT_PLANE, CORONAL: DEFAULT_PLANE, TRANSVERSE: DEFAULT_PLANE },
      dissectionLevel: 0,
      dissectionSteps: [],
      structureOpacity: {},
    });
  }

  private fail(error: LoadError): void {
    // Si ya se ve un nivel de detalle, el fallo del siguiente no lo retira.
    const hasModel = this.currentModel !== null;
    this.store.update({
      status: hasModel ? 'ready' : 'error',
      error: error.code,
      progress: hasModel ? 1 : 0,
    });
    this.metrics.recordLoadError();
    this.events.emit('error', error);
  }

  private isLodPending(): boolean {
    if (!this.manifest || !this.currentModel) return false;
    const preferred = chooseFile(this.manifest.asset.files, QUALITY_PROFILES[this.quality]);
    return preferred !== null && preferred.url !== this.currentModel.url;
  }

  /** Carga el nivel de detalle que prefiere el perfil actual (si es otro). */
  async reloadForQuality(): Promise<void> {
    if (this.manifest && this.isLodPending()) await this.loadManifest(this.manifest);
  }

  // --- Estado derivado -----------------------------------------------------------------------

  private layerStates(): LayerState[] {
    const present = this.registry.presentLayers();
    const order: LayerKey[] = [...this.dissectionOrder];
    for (const layer of [...LAYERS, UNASSIGNED] as LayerKey[])
      if (!order.includes(layer)) order.push(layer);
    return order
      .filter((layer) => present.includes(layer))
      .map((layer) => ({
        layer,
        visible: this.visibility.isLayerVisible(layer),
        opacity: this.transparency.layerOpacityOf(layer),
        dissected: this.visibility.isDissected(layer),
      }));
  }

  private syncVisibility(): void {
    this.store.update({
      layers: this.layerStates(),
      hidden: this.visibility.hiddenIds,
      isolated: this.visibility.isolatedIds,
      isolationMode: this.visibility.isolationMode,
      dissectionLevel: this.dissection.level,
    });
  }

  /** Por qué no se ve una estructura (null si se ve). */
  hiddenReason(id: string): HiddenReason | null {
    return this.visibility.hiddenReason(id);
  }

  // --- Selección y puntero -------------------------------------------------------------------

  select(id: string | null, additive = false): void {
    if (id !== null && !this.registry.has(id)) return;
    this.store.update({ pickedSide: null });
    this.selection.select(id, additive);
  }

  setSelection(ids: readonly string[]): void {
    this.selection.set(ids.filter((id) => this.registry.has(id)));
  }

  clearSelection(): void {
    this.selection.clear();
  }

  setHovered(id: string | null): void {
    if (this.store.getSnapshot().hovered === id) return;
    this.highlight.setHovered(id);
    this.store.update({ hovered: id });
  }

  /** Selección desde coordenadas normalizadas (-1 a 1). Devuelve la estructura pulsada. */
  pickAt(ndc: Vector2, additive = false): string | null {
    if (!this.attachment) return null;
    const hit = this.raycast.pick(ndc, this.attachment.camera);
    const id = hit?.structureId ?? null;
    const laterality = hit ? this.registry.lateralityOf(hit.mesh) : null;
    const side = laterality === 'LEFT' || laterality === 'RIGHT' ? laterality : null;
    this.store.update({ pickedSide: id && side ? { structureId: id, laterality: side } : null });
    if (id) this.selection.select(id, additive);
    else if (!additive) this.selection.clear();
    this.events.emit('pick', { structureId: id, additive, laterality });
    return id;
  }

  /** Descarta el clic en curso (p. ej., lo recibió el gizmo de orientación). */
  cancelPointer(): void {
    this.input?.cancel();
  }

  // --- Visibilidad, aislamiento y transparencia -----------------------------------------------

  hide(ids: readonly string[]): void {
    this.visibility.hide(ids);
    this.syncVisibility();
  }

  show(ids: readonly string[]): void {
    this.visibility.show(ids);
    this.syncVisibility();
  }

  /** Muestra todo: sin ocultaciones, aislamiento, filtros ni disección y con todas las capas. */
  showAll(): void {
    this.visibility.showAll();
    for (const layer of this.registry.presentLayers()) this.visibility.setLayerVisible(layer, true);
    this.dissection.setLevel(0);
    this.syncVisibility();
  }

  isolate(ids: readonly string[], mode: IsolationMode = 'hide'): void {
    const valid = ids.filter((id) => this.registry.has(id));
    this.visibility.isolate(valid, mode);
    this.syncVisibility();
    if (valid.length > 0) void this.frameStructures(valid);
  }

  clearIsolation(): void {
    this.visibility.clearIsolation();
    this.syncVisibility();
  }

  /** Hace visible una estructura quitando lo que la oculta (sin tocar las demás). */
  reveal(id: string): void {
    if (!this.registry.has(id)) return;
    const layer = this.registry.layerOf(id);
    this.visibility.show([id]);
    if (!this.visibility.isLayerVisible(layer)) this.visibility.setLayerVisible(layer, true);
    const step = this.dissection.dissectionSteps.indexOf(layer);
    if (step >= 0 && step < this.dissection.level) this.dissection.setLevel(step);
    const isolated = this.visibility.isolatedIds;
    if (isolated && !isolated.includes(id)) {
      this.visibility.isolate([...isolated, id], this.visibility.isolationMode);
    }
    if (this.visibility.hiddenReason(id) === 'filter') this.visibility.setFilter({});
    this.syncVisibility();
  }

  setLayerVisible(layer: LayerKey, visible: boolean): void {
    this.visibility.setLayerVisible(layer, visible);
    this.syncVisibility();
  }

  setLayerOpacity(layer: LayerKey, value: number): void {
    this.transparency.setLayerOpacity(layer, value);
    this.syncVisibility();
  }

  setStructureOpacity(id: string, value: number): void {
    if (!this.registry.has(id)) return;
    this.transparency.setStructureOpacity(id, value);
    const opacities = { ...this.store.getSnapshot().structureOpacity };
    const clamped = Math.min(1, Math.max(0, value));
    if (clamped >= 1) delete opacities[id];
    else opacities[id] = clamped;
    this.store.update({ structureOpacity: opacities });
  }

  setFilter(filter: StructureFilter): void {
    this.visibility.setFilter(filter);
    this.syncVisibility();
  }

  // --- Disección -----------------------------------------------------------------------------

  setDissectionLevel(level: number): void {
    this.dissection.setLevel(level);
    this.syncVisibility();
  }

  setPlane(axis: PlaneAxis, settings: Partial<PlaneSettings>): void {
    const planes = this.store.getSnapshot().planes;
    const next: PlaneSettings = {
      ...planes[axis],
      ...settings,
      position: Math.max(-1, Math.min(1, settings.position ?? planes[axis].position)),
    };
    this.dissection.setPlane(axis, next);
    this.store.update({ planes: { ...planes, [axis]: next } });
  }

  resetPlanes(): void {
    for (const axis of PLANE_AXES) this.dissection.setPlane(axis, DEFAULT_PLANE);
    this.store.update({
      planes: { SAGITTAL: DEFAULT_PLANE, CORONAL: DEFAULT_PLANE, TRANSVERSE: DEFAULT_PLANE },
    });
  }

  /** Vuelve al estado inicial del modelo: todo visible, opaco, sin cortes ni selección. */
  resetAll(): void {
    this.resetState();
    void this.frameAll();
  }

  /** Estado inicial del modelo sin mover la cámara. */
  private resetState(): void {
    this.showAll();
    this.resetPlanes();
    this.transparency.reset();
    this.transparency.apply();
    this.materials.setContextOpacity(1);
    this.materials.apply();
    this.clearRelations();
    this.selection.clear();
    this.store.update({ structureOpacity: {} });
    this.syncVisibility();
  }

  /**
   * Aplica la escena de un paso guiado (ADR 0030): parte del estado inicial del modelo y
   * aplica ocultaciones, aislamiento, disección, selección, etiquetas y cámara. Las
   * estructuras que no están en el modelo se ignoran y se devuelven para avisar.
   */
  async applyScene(scene: SceneState): Promise<string[]> {
    const missing = sceneStructureIds(scene).filter((id) => !this.registry.has(id));
    const known = (values: readonly string[] | undefined) =>
      (values ?? []).filter((id) => this.registry.has(id));
    this.resetState();
    const hidden = known(scene.hide);
    if (hidden.length > 0) this.visibility.hide(hidden);
    const isolated = known(scene.isolate?.ids);
    if (scene.isolate && isolated.length > 0) this.visibility.isolate(isolated, scene.isolate.mode);
    if (scene.dissectionLevel !== undefined) this.dissection.setLevel(scene.dissectionLevel);
    this.syncVisibility();
    this.selection.set(known(scene.select));
    if (scene.labels) this.setLabels(scene.labels);
    const focus = known(scene.focus);
    // Incluye las estructuras ocultas: encuadrar lo que se acaba de retirar tiene sentido.
    const box = focus.length > 0 ? this.registry.box(focus) : this.scene.modelBox();
    if (scene.view) await this.cameraManager?.setView(scene.view, box);
    else if (focus.length > 0) await this.cameraManager?.frame(box);
    return missing;
  }

  // --- Relaciones y etiquetas ----------------------------------------------------------------

  /** Resalta las relacionadas que están en el modelo; devuelve cuántas son. */
  showRelations(sourceId: string, items: readonly RelatedItem[]): number {
    if (!this.registry.has(sourceId)) return 0;
    const count = this.relationships.show(sourceId, items);
    this.store.update({
      related: {
        sourceId,
        items: items.filter(
          (item) => item.structureId !== sourceId && this.registry.has(item.structureId),
        ),
      },
    });
    return count;
  }

  clearRelations(): void {
    this.relationships.clear();
    this.store.update({ related: null });
  }

  setLabels(mode: LabelsMode): void {
    this.annotations.setMode(mode);
    this.store.update({ labels: mode });
  }

  setLocale(locale: Locale): void {
    this.annotations.setLocale(locale);
    this.invalidate();
  }

  labelPositions(width: number, height: number): LabelPosition[] {
    if (!this.attachment) return [];
    return this.annotations.positions(this.attachment.camera, width, height);
  }

  // --- Cámara --------------------------------------------------------------------------------

  async setView(view: CameraView): Promise<void> {
    await this.cameraManager?.setView(view, this.scene.modelBox());
  }

  async frameAll(): Promise<void> {
    await this.cameraManager?.frame(this.scene.modelBox());
  }

  async frameStructures(ids: readonly string[]): Promise<void> {
    await this.cameraManager?.frame(this.registry.box(ids, true));
  }

  async focusSelection(): Promise<void> {
    const ids = this.selection.selection;
    if (ids.length > 0) await this.frameStructures(ids);
  }

  /** Acerca (1) o aleja (-1) la cámara un paso: botones de la barra inferior del visor. */
  zoom(direction: 1 | -1): boolean {
    return this.cameraManager?.zoom(direction) ?? false;
  }

  /** Teclado del lienzo: flechas, +/-, F (encuadrar la selección) y Escape. */
  handleKey(key: string): boolean {
    if (key === 'Escape') {
      if (this.selection.selection.length === 0) return false;
      this.selection.clear();
      return true;
    }
    if (key === 'f' || key === 'F') {
      void this.focusSelection();
      return true;
    }
    return this.cameraManager?.handleKey(key) ?? false;
  }

  setReducedMotion(value: boolean): void {
    this.reducedMotion = value;
    this.cameraManager?.setReducedMotion(value);
  }

  /** Campo de visión vertical (20-75°): cámara configurable. */
  setFov(fov: number): void {
    const value = Math.min(75, Math.max(20, fov));
    this.cameraManager?.setFov(value);
    this.store.update({ fov: value });
  }

  // --- Calidad, rendimiento y métricas -------------------------------------------------------

  /**
   * Cambia el perfil. Píxeles, sombras, caché y resaltado se aplican al momento; el nivel de
   * detalle, con ``reloadForQuality`` (``lodPending`` lo indica), y el antialiasing, al
   * recrear el lienzo.
   */
  setQuality(name: QualityName): void {
    this.changeQuality(name, false);
  }

  setAutoQuality(enabled: boolean): void {
    this.adaptive.reset();
    this.store.update({ autoQuality: enabled });
  }

  private changeQuality(name: QualityName, automatic: boolean): void {
    const from = this.quality;
    if (name === from) return;
    this.applyProfile(QUALITY_PROFILES[name]);
    this.adaptive.reset();
    this.store.update({ quality: name });
    this.store.update({ lodPending: this.isLodPending() });
    this.events.emit('qualitychange', { from, to: name, automatic });
  }

  private observeFps(fps: number): void {
    if (!this.store.getSnapshot().autoQuality || this.quality === 'LOW') return;
    if (this.adaptive.observe(fps)) this.changeQuality(lowerQuality(this.quality), true);
  }

  private applyProfile(profile: QualityProfile): void {
    this.renderer.applyQuality(profile, this.attachment?.devicePixelRatio ?? 1);
    this.lighting.applyQuality(profile);
    this.cache.setCapacity(profile.cacheEntries);
    this.applyShadows(profile.shadows);
    if (!profile.hover) this.setHovered(null);
  }

  private applyShadows(enabled: boolean, force = false): void {
    const changed = enabled !== this.shadowsEnabled;
    if (!changed && !force) return;
    this.shadowsEnabled = enabled;
    this.scene.model?.traverse((child) => {
      if (!isMesh(child)) return;
      child.castShadow = enabled;
      child.receiveShadow = enabled;
      if (changed) for (const material of materialsOf(child)) material.needsUpdate = true;
    });
  }

  /**
   * Medición reproducible (sección 18): gira la cámara 360° durante ``durationMs`` pintando
   * sin pausa y resume los tiempos de fotograma. Devuelve null si no hay modelo o se cancela.
   */
  async runBenchmark(durationMs = 10_000): Promise<BenchmarkResult | null> {
    const camera = this.cameraManager;
    if (this.benchmark.running || !this.scene.model || !camera) return null;
    camera.setEnabled(false);
    this.setHovered(null);
    this.store.update({ benchmarking: true });
    const pending = this.benchmark.start(durationMs);
    this.invalidate();
    const summary = await pending;
    this.cameraManager?.setEnabled(true);
    this.store.update({ benchmarking: false });
    if (!summary) return null;
    const stats = this.renderer.stats();
    const result: BenchmarkResult = {
      ...summary,
      quality: this.quality,
      lod: this.currentModel?.lod ?? null,
      drawCalls: stats.drawCalls,
      triangles: stats.triangles,
    };
    this.benchmarks.push(result);
    if (this.benchmarks.length > MAX_BENCHMARKS) this.benchmarks.shift();
    return result;
  }

  cancelBenchmark(): void {
    this.benchmark.cancel();
  }

  recordApiTime(durationMs: number): void {
    this.metrics.recordApiTime(durationMs);
  }

  metricsSnapshot(jsHeapBytes?: number): MetricsSnapshot {
    return this.metrics.snapshot(this.renderer.stats(), {
      now: this.now(),
      ...(jsHeapBytes === undefined ? {} : { jsHeapBytes }),
      ...(this.memory
        ? { geometryBytes: this.memory.geometryBytes, textureBytes: this.memory.textureBytes }
        : {}),
    });
  }

  /** Informe JSON para el protocolo de medición (la interfaz añade los datos del dispositivo). */
  metricsReport(context: Record<string, unknown> = {}, jsHeapBytes?: number): MetricsReport {
    const state = this.store.getSnapshot();
    return {
      generatedAt: new Date().toISOString(),
      quality: state.quality,
      autoQuality: state.autoQuality,
      asset: state.asset
        ? {
            id: state.asset.id,
            title: state.asset.title,
            version: state.asset.version,
            lod: state.asset.lod,
            fictitious: state.asset.fictitious,
          }
        : null,
      metrics: this.metricsSnapshot(jsHeapBytes),
      benchmarks: [...this.benchmarks],
      context,
    };
  }
}
