import { readFile } from 'node:fs/promises';

import { describe, expect, it } from 'vitest';

import type { ObjMesh } from '../src/bodyparts3d/obj.ts';
import {
  type BodyNode,
  buildBody,
  findDuplicates,
  geometryFingerprint,
  GROUP_MATERIALS,
  readBodyNodes,
} from '../src/generate-body.ts';
import { inspectGlb } from '../src/inspect.ts';
import { createIO } from '../src/io.ts';
import { BODY_DATA_FILE, DEV_ASSETS_DIR } from '../src/paths.ts';

/** Triángulo de prueba (no es geometría de BodyParts3D). */
function triangle(offset = 0): ObjMesh {
  return {
    header: {},
    positions: new Float32Array([offset, 0, 0, offset + 1, 0, 0, offset, 1, 0]),
    normals: new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1]),
    indices: new Uint32Array([0, 1, 2]),
  };
}

const node = (name: string, group: string): BodyNode => ({
  node: name,
  fma: 'FMA900001',
  name: 'test',
  generic_fma: 'FMA900001',
  generic_name: 'test',
  laterality: 'MIDLINE',
  group,
});

describe('cuerpo completo de BodyParts3D (generate:body)', () => {
  it('detecta los duplicados geométricos exactos', () => {
    const meshes = new Map([
      ['FJ0002', triangle()],
      ['FJ0001', triangle()],
      ['FJ0003', triangle(5)],
    ]);
    expect(geometryFingerprint(triangle())).toBe(geometryFingerprint(triangle()));
    expect(findDuplicates(meshes)).toEqual([['FJ0001', 'FJ0002']]);
  });

  it('crea un nodo por malla con el material de su grupo', async () => {
    const document = buildBody(
      new Map([
        ['FJ0001', triangle()],
        ['FJ0002', triangle(2)],
      ]),
      [node('FJ0002', 'VEIN'), node('FJ0001', 'MUSCLE')],
    );
    const io = await createIO();
    const report = await inspectGlb(await io.writeBinary(document));
    expect(report.nodes.map((entry) => entry.name).filter((name) => name.startsWith('FJ'))).toEqual(
      ['FJ0001', 'FJ0002'],
    );
    const materials = document
      .getRoot()
      .listMaterials()
      .map((material) => material.getName());
    expect(materials.sort()).toEqual(
      [GROUP_MATERIALS.MUSCLE?.name, GROUP_MATERIALS.VEIN?.name].sort(),
    );
    expect(() => buildBody(new Map([['FJ0001', triangle()]]), [node('FJ0001', 'NADA')])).toThrow(
      'Grupo sin material: NADA.',
    );
  });

  it('el inventario versionado y el modelo coinciden', async () => {
    const { nodes, excluded } = await readBodyNodes();
    const model = JSON.parse(await readFile(BODY_DATA_FILE, 'utf8')) as {
      nodes: BodyNode[];
      excluded: Record<string, string>;
      files: { lod: string; storage_key: string; size_bytes: number }[];
    };
    expect(model.nodes).toEqual(nodes);
    expect(model.excluded).toEqual(excluded);
    expect(nodes).toHaveLength(2229);
    expect(new Set(nodes.map((entry) => entry.group))).toEqual(
      new Set(Object.keys(GROUP_MATERIALS).filter((group) => nodes.some((n) => n.group === group))),
    );
    for (const group of new Set(nodes.map((entry) => entry.group))) {
      expect(GROUP_MATERIALS[group], group).toBeDefined();
    }
    for (const file of model.files) {
      const bytes = await readFile(`${DEV_ASSETS_DIR}/${file.storage_key}`);
      expect(bytes.byteLength).toBe(file.size_bytes);
    }
  });
});
