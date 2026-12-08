import { Color, type Material, type Mesh, type Plane } from 'three';

import { materialsOf } from './three-utils';

/** Estilo de resaltado: color emisivo e intensidad. */
export interface HighlightStyle {
  color: string;
  intensity: number;
}

interface BaseAppearance {
  emissive: Color | null;
  emissiveIntensity: number;
  color: Color | null;
  opacity: number;
  transparent: boolean;
  depthWrite: boolean;
}

type Colored = Material & { color?: Color; emissive?: Color; emissiveIntensity?: number };

/**
 * Apariencia de las mallas por estructura (resaltado, opacidad y planos de corte).
 *
 * Cada malla recibe su propia copia del material: así una estructura nunca cambia el
 * aspecto de otra que comparta material, y los originales quedan intactos. El estado es
 * declarativo (lo que debe verse) y se aplica de una vez, sin depender del orden.
 */
export class MaterialStates {
  private readonly meshes = new Map<string, Mesh[]>();
  private readonly context: Mesh[] = [];
  private readonly highlight = new Map<string, HighlightStyle>();
  private readonly opacity = new Map<string, number>();
  private contextOpacity = 1;
  private planes: Plane[] = [];
  private readonly base = new WeakMap<Material, BaseAppearance>();
  private readonly originals = new WeakMap<Mesh, Material | Material[]>();

  register(structureId: string, meshes: Mesh[]): void {
    const list = this.meshes.get(structureId) ?? [];
    for (const mesh of meshes) {
      this.prepare(mesh);
      if (!list.includes(mesh)) list.push(mesh);
    }
    this.meshes.set(structureId, list);
  }

  registerContext(meshes: Mesh[]): void {
    for (const mesh of meshes) {
      this.prepare(mesh);
      this.context.push(mesh);
    }
  }

  private prepare(mesh: Mesh): void {
    if (this.originals.has(mesh)) return;
    this.originals.set(mesh, mesh.material);
    const clones = materialsOf(mesh).map((material) => {
      const clone = material.clone() as Colored;
      this.base.set(clone, {
        emissive: clone.emissive ? clone.emissive.clone() : null,
        emissiveIntensity: clone.emissiveIntensity ?? 1,
        color: clone.color ? clone.color.clone() : null,
        opacity: clone.opacity,
        transparent: clone.transparent,
        depthWrite: clone.depthWrite,
      });
      return clone;
    });
    mesh.material = Array.isArray(mesh.material) ? clones : (clones[0] as Material);
  }

  setHighlight(structureId: string, style: HighlightStyle | null): void {
    if (style) this.highlight.set(structureId, style);
    else this.highlight.delete(structureId);
  }

  getHighlight(structureId: string): HighlightStyle | null {
    return this.highlight.get(structureId) ?? null;
  }

  setOpacity(structureId: string, value: number): void {
    this.opacity.set(structureId, Math.min(1, Math.max(0, value)));
  }

  setContextOpacity(value: number): void {
    this.contextOpacity = Math.min(1, Math.max(0, value));
  }

  setPlanes(planes: Plane[]): void {
    this.planes = planes;
  }

  /** Aplica el estado a las mallas de las estructuras indicadas (todas si se omite). */
  apply(structureIds?: Iterable<string>): void {
    const ids = structureIds ? [...structureIds] : [...this.meshes.keys()];
    for (const id of ids) {
      const style = this.highlight.get(id) ?? null;
      const opacity = this.opacity.get(id) ?? 1;
      for (const mesh of this.meshes.get(id) ?? []) this.applyMesh(mesh, style, opacity);
    }
    if (!structureIds) {
      for (const mesh of this.context) this.applyMesh(mesh, null, this.contextOpacity);
    }
  }

  private applyMesh(mesh: Mesh, style: HighlightStyle | null, opacity: number): void {
    for (const material of materialsOf(mesh) as Colored[]) {
      const base = this.base.get(material);
      if (!base) continue;
      if (material.emissive && base.emissive) {
        if (style) {
          material.emissive.set(style.color);
          material.emissiveIntensity = style.intensity;
        } else {
          material.emissive.copy(base.emissive);
          material.emissiveIntensity = base.emissiveIntensity;
        }
      } else if (material.color && base.color) {
        material.color.copy(base.color);
        if (style) material.color.lerp(new Color(style.color), 0.5);
      }
      const finalOpacity = base.opacity * opacity;
      const transparent = base.transparent || finalOpacity < 1;
      const clipping = this.planes.length > 0 ? this.planes : null;
      const previousClipping = material.clippingPlanes?.length ?? 0;
      if (material.transparent !== transparent || previousClipping !== (clipping?.length ?? 0)) {
        material.needsUpdate = true; // cambia el programa del shader
      }
      material.opacity = finalOpacity;
      material.transparent = transparent;
      material.depthWrite = finalOpacity >= 1 ? base.depthWrite : false;
      material.clippingPlanes = clipping;
    }
  }

  /** Devuelve los materiales originales y libera las copias. */
  reset(): void {
    for (const mesh of [...[...this.meshes.values()].flat(), ...this.context]) {
      const original = this.originals.get(mesh);
      if (!original) continue;
      for (const material of materialsOf(mesh)) material.dispose();
      mesh.material = original;
      this.originals.delete(mesh);
    }
    this.meshes.clear();
    this.context.length = 0;
    this.highlight.clear();
    this.opacity.clear();
    this.contextOpacity = 1;
  }
}
