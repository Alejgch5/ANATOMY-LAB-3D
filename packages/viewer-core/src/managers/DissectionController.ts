import { type Box3, Plane, Vector3 } from 'three';

import { DEFAULT_DISSECTION_ORDER, type Layer, type LayerKey } from '../layers';
import type { MaterialStates } from '../materials';
import type { PlaneAxis, PlaneSettings } from '../types';
import type { VisibilityController } from './VisibilityController';

const AXES: Readonly<Record<PlaneAxis, Vector3>> = {
  SAGITTAL: new Vector3(1, 0, 0),
  TRANSVERSE: new Vector3(0, 1, 0),
  CORONAL: new Vector3(0, 0, 1),
};

/**
 * Disección virtual: retirada progresiva de capas de superficial a profunda y planos de
 * corte (sagital, coronal y transversal). Ninguna operación modifica la geometría: las capas
 * se ocultan y los planos recortan en el shader.
 */
export class DissectionController {
  private steps: LayerKey[] = [];
  private currentLevel = 0;
  private readonly settings = new Map<PlaneAxis, PlaneSettings>();
  private active: Plane[] = [];
  private box: Box3 | null = null;

  constructor(
    private readonly visibility: VisibilityController,
    private readonly materials: MaterialStates,
  ) {}

  /** Prepara los pasos con las capas presentes en el modelo, en el orden dado. */
  configure(
    presentLayers: readonly LayerKey[],
    order: readonly Layer[] = DEFAULT_DISSECTION_ORDER,
  ): void {
    this.steps = order.filter((layer) => presentLayers.includes(layer));
    this.currentLevel = 0;
    this.visibility.setDissected([]);
  }

  get dissectionSteps(): readonly LayerKey[] {
    return this.steps;
  }

  get level(): number {
    return this.currentLevel;
  }

  setLevel(level: number): number {
    this.currentLevel = Math.max(0, Math.min(this.steps.length, Math.round(level)));
    this.visibility.setDissected(this.steps.slice(0, this.currentLevel));
    return this.currentLevel;
  }

  setBox(box: Box3): void {
    this.box = box.clone();
    this.rebuildPlanes();
  }

  setPlane(axis: PlaneAxis, settings: PlaneSettings): void {
    this.settings.set(axis, {
      ...settings,
      position: Math.max(-1, Math.min(1, settings.position)),
    });
    this.rebuildPlanes();
  }

  get planes(): readonly Plane[] {
    return this.active;
  }

  private rebuildPlanes(): void {
    const planes: Plane[] = [];
    if (this.box && !this.box.isEmpty()) {
      const center = this.box.getCenter(new Vector3());
      const half = this.box.getSize(new Vector3()).multiplyScalar(0.5);
      for (const [axis, settings] of this.settings) {
        if (!settings.enabled) continue;
        const direction = AXES[axis];
        const offset = center.dot(direction) + settings.position * half.dot(direction);
        // Se conserva el lado al que apunta la normal: por defecto, el negativo del eje.
        const normal = direction.clone().multiplyScalar(settings.flipped ? 1 : -1);
        const point = direction.clone().multiplyScalar(offset);
        planes.push(new Plane().setFromNormalAndCoplanarPoint(normal, point));
      }
    }
    this.active = planes;
    this.materials.setPlanes(planes);
    this.materials.apply();
  }

  reset(): void {
    this.steps = [];
    this.currentLevel = 0;
    this.settings.clear();
    this.active = [];
    this.box = null;
  }
}
