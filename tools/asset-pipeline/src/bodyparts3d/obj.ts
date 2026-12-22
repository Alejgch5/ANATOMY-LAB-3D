/**
 * Lector de los archivos Wavefront OBJ de BodyParts3D 4.0.
 *
 * Cada archivo es una malla («ELEMENT») con una cabecera de comentarios (identificador del
 * archivo, concepto FMA, nombre en inglés, límites en milímetros...), vértices (`v`), normales
 * por vértice (`vn`) y triángulos (`f a//a b//b c//c`).
 *
 * Ejes de BodyParts3D, medidos en los propios datos: +X hacia la izquierda del sujeto (el fémur
 * izquierdo tiene X positiva), +Y hacia posterior (el esternón tiene la Y más negativa) y +Z
 * hacia superior, en milímetros. Los del proyecto (ADR 0019, convención de glTF): +X izquierda,
 * +Y superior y +Z anterior, en metros. La conversión es un giro de −90° alrededor de X, sin
 * reflexión: (x, y, z) → (x, z, −y), dividido entre 1000.
 */

export interface ObjMesh {
  /** Campos de la cabecera («File ID», «Concept ID», «English name»...). */
  header: Record<string, string>;
  /** Posiciones en metros, ya en los ejes del proyecto. */
  positions: Float32Array<ArrayBuffer>;
  /** Normales unitarias en los ejes del proyecto, alineadas con las posiciones. */
  normals: Float32Array<ArrayBuffer>;
  /** Triángulos (índices de vértice desde 0). */
  indices: Uint32Array<ArrayBuffer>;
}

export class ObjFormatError extends Error {}

const MM_TO_M = 1 / 1000;

/** Vértice de una cara: `a`, `a/t`, `a//n` o `a/t/n` (índices desde 1 o negativos). */
function parseVertexRef(token: string, count: number): { vertex: number; normal: number | null } {
  const [vertex = '', , normal = ''] = token.split('/');
  const resolve = (value: string) => {
    const index = Number.parseInt(value, 10);
    if (!Number.isInteger(index) || index === 0)
      throw new ObjFormatError(`Índice no válido: ${token}`);
    return index > 0 ? index - 1 : count + index;
  };
  return { vertex: resolve(vertex), normal: normal ? resolve(normal) : null };
}

export function parseObj(text: string): ObjMesh {
  const header: Record<string, string> = {};
  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];
  let inHeader = true;
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith('#')) {
      const match = inHeader ? /^#\s*([^:]+?)\s*:\s*(.*)$/.exec(line) : null;
      if (match?.[1] && match[2] !== undefined) header[match[1]] = match[2].trim();
      continue;
    }
    inHeader = false;
    const [keyword, ...fields] = line.split(/\s+/);
    if (keyword === 'v' || keyword === 'vn') {
      const [x, y, z] = fields.map(Number);
      if (x === undefined || y === undefined || z === undefined || [x, y, z].some(Number.isNaN)) {
        throw new ObjFormatError(`Coordenadas no válidas: ${line}`);
      }
      if (keyword === 'v') positions.push(x * MM_TO_M, z * MM_TO_M, -y * MM_TO_M);
      else {
        const length = Math.hypot(x, y, z) || 1;
        normals.push(x / length, z / length, -y / length);
      }
    } else if (keyword === 'f') {
      const count = positions.length / 3;
      const refs = fields.map((field) => parseVertexRef(field, count));
      // Las normales de BodyParts3D van alineadas con los vértices (`a//a`): si no fuera así,
      // no se podrían guardar como un único atributo por vértice.
      for (const ref of refs) {
        if (ref.normal !== null && ref.normal !== ref.vertex) {
          throw new ObjFormatError(`Normal no alineada con su vértice: ${line}`);
        }
      }
      // Abanico: un polígono de n vértices da n − 2 triángulos.
      for (let index = 1; index + 1 < refs.length; index += 1) {
        indices.push(refs[0]!.vertex, refs[index]!.vertex, refs[index + 1]!.vertex);
      }
    }
  }
  if (normals.length !== positions.length) {
    throw new ObjFormatError(
      `La malla ${header['File ID'] ?? ''} tiene ${positions.length / 3} vértices y ${normals.length / 3} normales.`,
    );
  }
  const vertexCount = positions.length / 3;
  if (indices.some((index) => index < 0 || index >= vertexCount)) {
    throw new ObjFormatError(`La malla ${header['File ID'] ?? ''} usa vértices inexistentes.`);
  }
  return {
    header,
    positions: Float32Array.from(positions),
    normals: Float32Array.from(normals),
    indices: Uint32Array.from(indices),
  };
}
