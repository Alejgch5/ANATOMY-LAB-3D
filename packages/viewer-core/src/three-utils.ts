import type { Line, Material, Mesh, Object3D, Texture } from 'three';

// Guardas de tipo: ``instanceof`` sobre clases genéricas de Three.js estrecha a ``any``.

export function isMesh(object: Object3D | null | undefined): object is Mesh {
  return (object as Partial<Mesh> | null | undefined)?.isMesh === true;
}

export function isLine(object: Object3D | null | undefined): object is Line {
  return (object as Partial<Line> | null | undefined)?.isLine === true;
}

export function isTexture(value: unknown): value is Texture {
  return (
    typeof value === 'object' && value !== null && (value as Partial<Texture>).isTexture === true
  );
}

export function materialsOf(mesh: Mesh): Material[] {
  return Array.isArray(mesh.material) ? mesh.material : [mesh.material];
}
