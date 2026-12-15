/**
 * Lectura de la exportación del modelo de Z-Anatomy (ADR 0038), hecha con Blender por
 * tools/asset-pipeline/blender/export_z_anatomy.py:
 *
 * - `index.json`: un registro por objeto (nombre, colecciones, desplazamiento en el binario y
 *   número de vértices y triángulos);
 * - `geometry.bin`: por objeto, sus vértices (float32 x, y, z) y sus triángulos (int32), en
 *   little-endian y en coordenadas del mundo del modelo.
 *
 * Ejes de Z-Anatomy, medidos en los propios datos (como BodyParts3D, de la que deriva): +X hacia
 * la izquierda del sujeto, +Y hacia posterior y +Z hacia superior, en metros. Los del proyecto
 * (ADR 0019): +X izquierda, +Y superior y +Z anterior. La conversión es un giro de −90°
 * alrededor de X, sin reflexión: (x, y, z) → (x, z, −y).
 */

export interface ExportEntry {
  name: string;
  type: 'MESH' | 'CURVE';
  collections: string[];
  offset: number;
  vertices: number;
  triangles: number;
}

export interface ExportedMesh {
  /** Posiciones en metros, ya en los ejes del proyecto. */
  positions: Float32Array<ArrayBuffer>;
  /** Normales unitarias por vértice (suavizadas por el área de las caras). */
  normals: Float32Array<ArrayBuffer>;
  indices: Uint32Array<ArrayBuffer>;
  curve: boolean;
}

export class ExportFormatError extends Error {}

/** Lee la malla de un objeto del binario y la pasa a los ejes del proyecto. */
export function readExportedMesh(geometry: Uint8Array, entry: ExportEntry): ExportedMesh {
  const vertexBytes = entry.vertices * 12;
  const end = entry.offset + vertexBytes + entry.triangles * 12;
  if (entry.offset < 0 || end > geometry.byteLength) {
    throw new ExportFormatError(`${entry.name}: fuera del archivo de geometría.`);
  }
  const view = new DataView(geometry.buffer, geometry.byteOffset, geometry.byteLength);
  const positions = new Float32Array(entry.vertices * 3);
  for (let vertex = 0; vertex < entry.vertices; vertex += 1) {
    const base = entry.offset + vertex * 12;
    const x = view.getFloat32(base, true);
    const y = view.getFloat32(base + 4, true);
    const z = view.getFloat32(base + 8, true);
    positions[vertex * 3] = x;
    positions[vertex * 3 + 1] = z;
    positions[vertex * 3 + 2] = -y;
  }
  const indices = new Uint32Array(entry.triangles * 3);
  for (let index = 0; index < indices.length; index += 1) {
    const value = view.getInt32(entry.offset + vertexBytes + index * 4, true);
    if (value < 0 || value >= entry.vertices) {
      throw new ExportFormatError(`${entry.name}: índice de vértice fuera de rango (${value}).`);
    }
    indices[index] = value;
  }
  return {
    positions,
    normals: vertexNormals(positions, indices),
    indices,
    curve: entry.type === 'CURVE',
  };
}

/** Normales por vértice: suma de las normales de sus caras ponderadas por el área. */
export function vertexNormals(
  positions: Float32Array<ArrayBuffer>,
  indices: Uint32Array<ArrayBuffer>,
): Float32Array<ArrayBuffer> {
  const normals = new Float32Array(positions.length);
  for (let triangle = 0; triangle < indices.length; triangle += 3) {
    const a = indices[triangle]! * 3;
    const b = indices[triangle + 1]! * 3;
    const c = indices[triangle + 2]! * 3;
    const ux = positions[b]! - positions[a]!;
    const uy = positions[b + 1]! - positions[a + 1]!;
    const uz = positions[b + 2]! - positions[a + 2]!;
    const vx = positions[c]! - positions[a]!;
    const vy = positions[c + 1]! - positions[a + 1]!;
    const vz = positions[c + 2]! - positions[a + 2]!;
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    for (const vertex of [a, b, c]) {
      normals[vertex] = normals[vertex]! + nx;
      normals[vertex + 1] = normals[vertex + 1]! + ny;
      normals[vertex + 2] = normals[vertex + 2]! + nz;
    }
  }
  for (let vertex = 0; vertex < normals.length; vertex += 3) {
    const length = Math.hypot(normals[vertex]!, normals[vertex + 1]!, normals[vertex + 2]!);
    if (length > 0) {
      normals[vertex] = normals[vertex]! / length;
      normals[vertex + 1] = normals[vertex + 1]! / length;
      normals[vertex + 2] = normals[vertex + 2]! / length;
    } else {
      normals[vertex + 1] = 1;
    }
  }
  return normals;
}
