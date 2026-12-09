import { type LayerKey, UNASSIGNED } from '../layers';
import type { IsolationMode } from '../types';
import type { ModelRegistry } from './ModelRegistry';
import type { TransparencyController } from './TransparencyController';

/** Por qué no se ve una estructura (para explicarlo en la interfaz). */
export type HiddenReason = 'hidden' | 'layer' | 'dissected' | 'isolation' | 'filter';

export interface StructureFilter {
  system?: string | null;
  region?: string | null;
}

/**
 * Visibilidad efectiva de cada estructura. Ocultar no modifica la geometría (sección 8.3):
 * solo cambia ``visible``. Una estructura se ve si su capa está activa y no disecada, no
 * está oculta, pasa los filtros de sistema y región y, si hay aislamiento, forma parte de
 * él (en modo «fantasma» las demás se ven translúcidas).
 */
export class VisibilityController {
  private readonly hidden = new Set<string>();
  private isolation: { ids: Set<string>; mode: IsolationMode } | null = null;
  private readonly layerVisible = new Map<LayerKey, boolean>();
  private dissected = new Set<LayerKey>();
  private filter: StructureFilter = {};

  constructor(
    private readonly registry: ModelRegistry,
    private readonly transparency: TransparencyController,
  ) {}

  hide(ids: Iterable<string>): void {
    for (const id of ids) this.hidden.add(id);
    this.apply();
  }

  show(ids: Iterable<string>): void {
    for (const id of ids) this.hidden.delete(id);
    this.apply();
  }

  /** Muestra todo: quita ocultaciones, aislamiento y filtros (no la disección). */
  showAll(): void {
    this.hidden.clear();
    this.isolation = null;
    this.filter = {};
    this.apply();
  }

  isolate(ids: Iterable<string>, mode: IsolationMode = 'hide'): void {
    const set = new Set(ids);
    this.isolation = set.size > 0 ? { ids: set, mode } : null;
    this.apply();
  }

  clearIsolation(): void {
    this.isolation = null;
    this.apply();
  }

  setLayerVisible(layer: LayerKey, visible: boolean): void {
    this.layerVisible.set(layer, visible);
    this.apply();
  }

  isLayerVisible(layer: LayerKey): boolean {
    return this.layerVisible.get(layer) ?? true;
  }

  setDissected(layers: Iterable<LayerKey>): void {
    this.dissected = new Set(layers);
    this.apply();
  }

  isDissected(layer: LayerKey): boolean {
    return this.dissected.has(layer);
  }

  setFilter(filter: StructureFilter): void {
    this.filter = { ...filter };
    this.apply();
  }

  get hiddenIds(): string[] {
    return [...this.hidden];
  }

  get isolatedIds(): string[] | null {
    return this.isolation ? [...this.isolation.ids] : null;
  }

  get isolationMode(): IsolationMode {
    return this.isolation?.mode ?? 'hide';
  }

  private passesFilter(id: string): boolean {
    const entry = this.registry.entry(id);
    if (!entry) return false;
    if (this.filter.system && !entry.systems.includes(this.filter.system)) return false;
    if (this.filter.region && !entry.regions.includes(this.filter.region)) return false;
    return true;
  }

  /** Primera causa por la que la estructura no se ve, o null si se ve. */
  hiddenReason(id: string): HiddenReason | null {
    const layer = this.registry.layerOf(id);
    if (this.hidden.has(id)) return 'hidden';
    if (!this.isLayerVisible(layer)) return 'layer';
    if (this.dissected.has(layer)) return 'dissected';
    if (this.isolation && this.isolation.mode === 'hide' && !this.isolation.ids.has(id))
      return 'isolation';
    if (!this.passesFilter(id)) return 'filter';
    return null;
  }

  isStructureVisible(id: string): boolean {
    return this.hiddenReason(id) === null;
  }

  get currentFilter(): StructureFilter {
    return { ...this.filter };
  }

  apply(): void {
    for (const id of this.registry.ids()) {
      const visible = this.isStructureVisible(id);
      for (const mesh of this.registry.meshesOf(id)) mesh.visible = visible;
    }
    const contextVisible =
      this.isLayerVisible(UNASSIGNED) && !this.dissected.has(UNASSIGNED) && this.isolation === null;
    for (const mesh of this.registry.contextMeshes()) mesh.visible = contextVisible;
    const ghosted =
      this.isolation?.mode === 'ghost'
        ? this.registry.ids().filter((id) => !this.isolation?.ids.has(id))
        : [];
    this.transparency.setGhosted(ghosted);
  }

  reset(): void {
    this.hidden.clear();
    this.isolation = null;
    this.layerVisible.clear();
    this.dissected.clear();
    this.filter = {};
  }
}
