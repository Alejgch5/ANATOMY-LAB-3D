import type {
  IsolationMode,
  LabelsMode,
  PlaneAxis,
  PlaneSettings,
  RelatedItem,
  StructureEntry,
} from './types';
import type { LayerKey } from './layers';
import type { QualityName } from './quality';

export type ViewerStatus = 'idle' | 'loading' | 'ready' | 'error';

export interface LayerState {
  layer: LayerKey;
  visible: boolean;
  opacity: number;
  dissected: boolean;
}

export interface LoadedAsset {
  id: string;
  title: string;
  version: string;
  /** Nivel de detalle que se ve ahora (null mientras no hay modelo). */
  lod: string | null;
  fictitious: boolean;
  license: string;
  licenseUrl: string | null;
  attribution: string;
}

export interface ViewerState {
  status: ViewerStatus;
  progress: number;
  /** Código del último error de carga (LoadErrorCode); la interfaz lo traduce. */
  error: string | null;
  asset: LoadedAsset | null;
  structures: StructureEntry[];
  layers: LayerState[];
  hidden: string[];
  isolated: string[] | null;
  isolationMode: IsolationMode;
  selection: string[];
  /**
   * Lado (izquierdo o derecho) de la estructura par que se pulsó en el modelo. Las
   * estructuras son genéricas y la lateralidad está en los nodos (ADR 0015): seleccionar el
   * fémur resalta los dos, pero el clic dice cuál era. Null si la selección no vino de un clic
   * en una instancia lateral.
   */
  pickedSide: { structureId: string; laterality: 'LEFT' | 'RIGHT' } | null;
  hovered: string | null;
  dissectionLevel: number;
  dissectionSteps: LayerKey[];
  planes: Record<PlaneAxis, PlaneSettings>;
  quality: QualityName;
  /** Reduce el perfil si el rendimiento medido es bajo. */
  autoQuality: boolean;
  /** El perfil vigente prefiere otro nivel de detalle que el que se ve. */
  lodPending: boolean;
  benchmarking: boolean;
  /** Opacidad por estructura (solo las distintas de 1). */
  structureOpacity: Record<string, number>;
  labels: LabelsMode;
  /** Campo de visión vertical de la cámara, en grados. */
  fov: number;
  related: { sourceId: string; items: RelatedItem[] } | null;
  missingNodes: string[];
  unmappedNodes: string[];
}

export const DEFAULT_PLANE: PlaneSettings = { enabled: false, position: 0, flipped: false };

export function initialState(quality: QualityName): ViewerState {
  return {
    status: 'idle',
    progress: 0,
    error: null,
    asset: null,
    structures: [],
    layers: [],
    hidden: [],
    isolated: null,
    isolationMode: 'hide',
    selection: [],
    pickedSide: null,
    hovered: null,
    dissectionLevel: 0,
    dissectionSteps: [],
    planes: { SAGITTAL: DEFAULT_PLANE, CORONAL: DEFAULT_PLANE, TRANSVERSE: DEFAULT_PLANE },
    quality,
    autoQuality: true,
    lodPending: false,
    benchmarking: false,
    structureOpacity: {},
    labels: 'selection',
    fov: 45,
    related: null,
    missingNodes: [],
    unmappedNodes: [],
  };
}

/**
 * Estado observable del visor. ``getSnapshot`` devuelve la misma referencia mientras no
 * cambie nada, como exige ``useSyncExternalStore`` de React.
 */
export class ViewerStore {
  private state: ViewerState;
  private readonly listeners = new Set<() => void>();

  constructor(state: ViewerState) {
    this.state = state;
  }

  readonly getSnapshot = (): ViewerState => this.state;

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  update(patch: Partial<ViewerState>): void {
    const changed = (Object.keys(patch) as (keyof ViewerState)[]).some(
      (key) => this.state[key] !== patch[key],
    );
    if (!changed) return;
    this.state = { ...this.state, ...patch };
    for (const listener of this.listeners) listener();
  }
}
