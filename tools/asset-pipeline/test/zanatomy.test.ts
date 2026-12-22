import { readFile } from 'node:fs/promises';

import { describe, expect, it } from 'vitest';

import { GROUP_MATERIALS } from '../src/generate-body.ts';
import {
  buildZAnatomy,
  generateZAnatomyGlb,
  readZNodes,
  type ZNode,
  type ZSource,
} from '../src/generate-zanatomy.ts';
import { inspectGlb, sha256 } from '../src/inspect.ts';
import { DEV_ASSETS_DIR, Z_ANATOMY_DATA_FILE } from '../src/paths.ts';
import {
  type ExportEntry,
  ExportFormatError,
  readExportedMesh,
  vertexNormals,
} from '../src/zanatomy/export.ts';

/** Exportación de prueba: un triángulo en los ejes de Z-Anatomy (no es geometría real). */
function exported(indices = [0, 1, 2]): { geometry: Uint8Array; entry: ExportEntry } {
  const vertices = [0, 0, 0, 1, 0, 0, 0, 1, 0];
  const buffer = new ArrayBuffer(vertices.length * 4 + indices.length * 4);
  const view = new DataView(buffer);
  vertices.forEach((value, index) => view.setFloat32(index * 4, value, true));
  indices.forEach((value, index) => view.setInt32(vertices.length * 4 + index * 4, value, true));
  return {
    geometry: new Uint8Array(buffer),
    entry: {
      name: 'Test nerve.r',
      type: 'CURVE',
      collections: ['7: Nervous system & Sense organs'],
      offset: 0,
      vertices: 3,
      triangles: indices.length / 3,
    },
  };
}

const node = (name: string, group: string): ZNode => ({
  node: name,
  name: 'Test',
  laterality: 'RIGHT',
  key: 'FMA910002',
  fma: 'FMA910002',
  term: '',
  group,
  system: '7: Nervous system & Sense organs',
  regions: [],
});

const source = { attribution: 'Prueba', license: 'CC BY-SA 4.0' } as unknown as ZSource;

describe('cuerpo de Z-Anatomy (generate:zanatomy)', () => {
  it('lee la exportación y la pasa a los ejes del proyecto', () => {
    const { geometry, entry } = exported();
    const mesh = readExportedMesh(geometry, entry);
    // (x, y, z) de Z-Anatomy → (x, z, −y): +Y posterior pasa a −Z (anterior es +Z).
    expect(Array.from(mesh.positions)).toEqual([0, 0, -0, 1, 0, -0, 0, 0, -1]);
    expect(Array.from(mesh.indices)).toEqual([0, 1, 2]);
    expect(mesh.curve).toBe(true);
    for (let vertex = 0; vertex < 3; vertex += 1) {
      const [x, y, z] = mesh.normals.slice(vertex * 3, vertex * 3 + 3);
      expect(Math.hypot(x!, y!, z!)).toBeCloseTo(1);
    }
  });

  it('rechaza índices o desplazamientos fuera del archivo', () => {
    const { geometry, entry } = exported([0, 1, 7]);
    expect(() => readExportedMesh(geometry, entry)).toThrow(ExportFormatError);
    expect(() => readExportedMesh(geometry, { ...entry, offset: 64 })).toThrow(
      'fuera del archivo de geometría',
    );
  });

  it('las normales de un vértice sin caras apuntan hacia arriba', () => {
    const normals = vertexNormals(new Float32Array(3), new Uint32Array(0));
    expect(Array.from(normals)).toEqual([0, 1, 0]);
  });

  it('crea un nodo por objeto con su material y lo simplifica por niveles', async () => {
    const { geometry, entry } = exported();
    const mesh = readExportedMesh(geometry, entry);
    const meshes = new Map([['Test nerve.r', mesh]]);
    const document = buildZAnatomy(meshes, [node('Test nerve.r', 'NERVE')], source);
    expect(
      document
        .getRoot()
        .listMaterials()
        .map((material) => material.getName()),
    ).toEqual([GROUP_MATERIALS.NERVE?.name]);
    const glb = await generateZAnatomyGlb(meshes, [node('Test nerve.r', 'NERVE')], source, 'LOW');
    const report = await inspectGlb(glb);
    expect(report.meshNodes).toEqual(['Test nerve.r']);
    expect(report.copyright).toBe('Prueba');
    expect(() => buildZAnatomy(meshes, [node('Test nerve.r', 'NADA')], source)).toThrow(
      'Grupo sin material: NADA.',
    );
  });

  it('el inventario versionado y el modelo coinciden', async () => {
    const { nodes } = await readZNodes();
    const model = JSON.parse(await readFile(Z_ANATOMY_DATA_FILE, 'utf8')) as {
      nodes: ZNode[];
      files: { lod: string; storage_key: string; size_bytes: number; checksum_sha256: string }[];
    };
    expect(model.nodes).toEqual(nodes);
    expect(nodes).toHaveLength(2583);
    for (const group of new Set(nodes.map((entry) => entry.group))) {
      expect(GROUP_MATERIALS[group], group).toBeDefined();
    }
    for (const file of model.files) {
      const bytes = await readFile(`${DEV_ASSETS_DIR}/${file.storage_key}`);
      expect(bytes.byteLength).toBe(file.size_bytes);
      expect(sha256(bytes)).toBe(file.checksum_sha256);
    }
  });
});
