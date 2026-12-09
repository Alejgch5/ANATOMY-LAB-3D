import {
  type Camera,
  type Mesh,
  type Object3D,
  type Plane,
  Raycaster,
  type Vector2,
  type Vector3,
} from 'three';

import type { ModelRegistry } from './ModelRegistry';
import { PICKABLE_OPACITY, type TransparencyController } from './TransparencyController';

export interface PickResult {
  structureId: string;
  point: Vector3;
  distance: number;
  mesh: Mesh;
}

function visibleInTree(object: Object3D): boolean {
  for (let node: Object3D | null = object; node; node = node.parent) {
    if (!node.visible) return false;
  }
  return true;
}

/**
 * Selección por rayo. Three.js no tiene en cuenta la visibilidad ni los planos de corte al
 * lanzar rayos: aquí se descartan las mallas ocultas, fantasma o casi transparentes y los
 * impactos en la parte recortada. La geometría de contexto visible no se selecciona, pero
 * tapa lo que hay detrás (un clic sobre ella no atraviesa el modelo).
 */
export class RaycastManager {
  private readonly raycaster = new Raycaster();

  constructor(
    private readonly registry: ModelRegistry,
    private readonly transparency: TransparencyController,
    private readonly planes: () => readonly Plane[],
  ) {}

  /** ``ndc``: coordenadas normalizadas del puntero (-1 a 1). */
  pick(ndc: Vector2, camera: Camera): PickResult | null {
    this.raycaster.setFromCamera(ndc, camera);
    const structures = this.registry.mappedMeshes().filter((mesh) => {
      const id = this.registry.structureOf(mesh);
      return (
        id !== null &&
        visibleInTree(mesh) &&
        !this.transparency.isGhosted(id) &&
        this.transparency.effectiveOpacity(id) > PICKABLE_OPACITY
      );
    });
    const occluders =
      this.transparency.contextOpacity() > PICKABLE_OPACITY
        ? this.registry.contextMeshes().filter(visibleInTree)
        : [];
    const planes = this.planes();
    for (const hit of this.raycaster.intersectObjects([...structures, ...occluders], false)) {
      if (!planes.every((plane) => plane.distanceToPoint(hit.point) >= -1e-6)) continue;
      const structureId = this.registry.structureOf(hit.object);
      if (!structureId) return null; // contexto delante
      return { structureId, point: hit.point, distance: hit.distance, mesh: hit.object as Mesh };
    }
    return null;
  }
}
