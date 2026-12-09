import { type LayerKey, UNASSIGNED } from '../layers';
import type { MaterialStates } from '../materials';
import type { ModelRegistry } from './ModelRegistry';

/** Opacidad de las estructuras fuera de un aislamiento «fantasma». */
export const GHOST_OPACITY = 0.12;
/** Por debajo de esta opacidad una estructura no se puede seleccionar. */
export const PICKABLE_OPACITY = 0.05;

/** Transparencia por estructura y por capa; el efecto final es el producto de ambas. */
export class TransparencyController {
  private readonly structureOpacity = new Map<string, number>();
  private readonly layerOpacity = new Map<LayerKey, number>();
  private ghosted = new Set<string>();

  constructor(
    private readonly registry: ModelRegistry,
    private readonly materials: MaterialStates,
  ) {}

  setStructureOpacity(id: string, value: number): void {
    this.structureOpacity.set(id, Math.min(1, Math.max(0, value)));
    this.apply([id]);
  }

  setLayerOpacity(layer: LayerKey, value: number): void {
    this.layerOpacity.set(layer, Math.min(1, Math.max(0, value)));
    this.apply(this.registry.ids().filter((id) => this.registry.layerOf(id) === layer));
    if (layer === UNASSIGNED) {
      this.materials.setContextOpacity(this.layerOpacity.get(UNASSIGNED) ?? 1);
      this.materials.apply();
    }
  }

  layerOpacityOf(layer: LayerKey): number {
    return this.layerOpacity.get(layer) ?? 1;
  }

  /** Opacidad de la geometría de contexto (capa sin asignar). */
  contextOpacity(): number {
    return this.layerOpacityOf(UNASSIGNED);
  }

  setGhosted(ids: Iterable<string>): void {
    const next = new Set(ids);
    const changed = [...new Set([...this.ghosted, ...next])];
    this.ghosted = next;
    this.apply(changed);
  }

  isGhosted(id: string): boolean {
    return this.ghosted.has(id);
  }

  effectiveOpacity(id: string): number {
    const structure = this.structureOpacity.get(id) ?? 1;
    const layer = this.layerOpacity.get(this.registry.layerOf(id)) ?? 1;
    return structure * layer * (this.ghosted.has(id) ? GHOST_OPACITY : 1);
  }

  apply(ids: Iterable<string> = this.registry.ids()): void {
    const list = [...ids];
    for (const id of list) this.materials.setOpacity(id, this.effectiveOpacity(id));
    this.materials.apply(list);
  }

  reset(): void {
    this.structureOpacity.clear();
    this.layerOpacity.clear();
    this.ghosted.clear();
  }
}
