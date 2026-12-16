/**
 * Geometría de un nodo del GLB del Human Reference Atlas en coordenadas del mundo (ADR 0039).
 *
 * Los ejes del HRA ya son los del proyecto (+X izquierda del sujeto, +Y superior, +Z anterior,
 * en metros; comprobado con la posición del corazón, el bazo, el hígado y los riñones), así que
 * solo se aplica la matriz del mundo de cada nodo a las posiciones. No se copian las normales
 * (muchas son por cara y el generador las calcula por vértice tras simplificar), ni los colores
 * por vértice, las coordenadas de textura o las tangentes.
 */
import type { Node } from '@gltf-transform/core';

export interface BakedMesh {
  positions: Float32Array<ArrayBuffer>;
  indices: Uint32Array<ArrayBuffer>;
  /** Superficie en m² (para el presupuesto de triángulos de cada nivel). */
  area: number;
}

export class BakeError extends Error {}

export function triangleArea(positions: Float32Array, indices: Uint32Array): number {
  let area = 0;
  for (let t = 0; t < indices.length; t += 3) {
    const a = indices[t]! * 3;
    const b = indices[t + 1]! * 3;
    const c = indices[t + 2]! * 3;
    const ux = positions[b]! - positions[a]!;
    const uy = positions[b + 1]! - positions[a + 1]!;
    const uz = positions[b + 2]! - positions[a + 2]!;
    const vx = positions[c]! - positions[a]!;
    const vy = positions[c + 1]! - positions[a + 1]!;
    const vz = positions[c + 2]! - positions[a + 2]!;
    area += 0.5 * Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
  }
  return area;
}

/** Las primitivas de triángulos del nodo, unidas y en coordenadas del mundo. */
export function bakeNode(node: Node): BakedMesh {
  const mesh = node.getMesh();
  if (!mesh) throw new BakeError(`${node.getName()}: el nodo no tiene malla.`);
  const world = node.getWorldMatrix();
  const positions: number[] = [];
  const indices: number[] = [];
  for (const primitive of mesh.listPrimitives()) {
    if (primitive.getMode() !== 4) {
      throw new BakeError(`${node.getName()}: primitiva que no es de triángulos.`);
    }
    const position = primitive.getAttribute('POSITION');
    if (!position) throw new BakeError(`${node.getName()}: primitiva sin POSITION.`);
    const base = positions.length / 3;
    const count = position.getCount();
    const p = [0, 0, 0];
    for (let index = 0; index < count; index += 1) {
      position.getElement(index, p);
      const [x, y, z] = p as [number, number, number];
      positions.push(
        world[0] * x + world[4] * y + world[8] * z + world[12],
        world[1] * x + world[5] * y + world[9] * z + world[13],
        world[2] * x + world[6] * y + world[10] * z + world[14],
      );
    }
    const accessor = primitive.getIndices();
    const total = accessor ? accessor.getCount() : count;
    if (total % 3 !== 0) throw new BakeError(`${node.getName()}: índices incompletos.`);
    for (let index = 0; index < total; index += 1) {
      const value = accessor ? accessor.getScalar(index) : index;
      if (value >= count) throw new BakeError(`${node.getName()}: índice fuera de la malla.`);
      indices.push(base + value);
    }
  }
  const bakedPositions = new Float32Array(positions);
  const bakedIndices = new Uint32Array(indices);
  return {
    positions: bakedPositions,
    indices: bakedIndices,
    area: triangleArea(bakedPositions, bakedIndices),
  };
}
