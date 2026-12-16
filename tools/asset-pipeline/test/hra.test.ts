import { readFile } from 'node:fs/promises';

import { Document } from '@gltf-transform/core';
import { describe, expect, it } from 'vitest';

import { GROUP_MATERIALS } from '../src/generate-body.ts';
import {
  BUDGET,
  buildHra,
  generateHraGlb,
  type HraContextNode,
  type HraNode,
  type HraSource,
  keepRatio,
  readHraNodes,
} from '../src/generate-hra.ts';
import { BakeError, bakeNode, triangleArea } from '../src/hra/bake.ts';
import { inspectGlb, sha256 } from '../src/inspect.ts';
import { DEV_ASSETS_DIR, HRA_DATA_FILE } from '../src/paths.ts';

/** Un triángulo rectángulo de catetos 1 en un nodo con la transformación dada (no es anatomía). */
function triangleNode(options: {
  translation?: [number, number, number];
  rotation?: [number, number, number, number];
  indices?: number[];
  mode?: number;
}) {
  const document = new Document();
  const buffer = document.createBuffer();
  const primitive = document
    .createPrimitive()
    .setAttribute(
      'POSITION',
      document
        .createAccessor()
        .setType('VEC3')
        .setArray(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]))
        .setBuffer(buffer),
    )
    .setIndices(
      document
        .createAccessor()
        .setType('SCALAR')
        .setArray(new Uint32Array(options.indices ?? [0, 1, 2]))
        .setBuffer(buffer),
    );
  if (options.mode !== undefined) primitive.setMode(options.mode as 4);
  const parent = document.createNode('padre').setTranslation(options.translation ?? [0, 0, 0]);
  const node = document
    .createNode('VH_F_prueba')
    .setRotation(options.rotation ?? [0, 0, 0, 1])
    .setMesh(document.createMesh('VH_F_prueba').addPrimitive(primitive));
  parent.addChild(node);
  document.createScene().addChild(parent);
  return node;
}

const node = (name: string, group: string): HraNode => ({
  node: name,
  name: 'Test organ',
  laterality: 'LEFT',
  key: 'FMA920002',
  fma: 'FMA920002',
  uberon: '',
  crosswalk: 'FMA:920003',
  method: 'crosswalk_fma',
  group,
  system: 'VH_F_reproductive_system',
  side_from_position: false,
});

const context = (name: string): HraContextNode => ({ node: name, group: 'CNS', reason: '' });

const source = {
  title: '3D Reference Organ Set for United, Female',
  version: 'v1.10',
  doi: 'https://doi.org/10.48539/HBM637.DWBM.744',
  attribution: 'Prueba',
  license: 'CC BY 4.0',
} as unknown as HraSource;

describe('cuerpo femenino del Human Reference Atlas (generate:hra)', () => {
  it('pasa la geometría a coordenadas del mundo y mide su superficie', () => {
    // Giro de 90° alrededor de Z y traslado del padre: (1, 0, 0) → (0, 1, 0) + (2, 0, 0).
    const half = Math.SQRT1_2;
    const baked = bakeNode(triangleNode({ translation: [2, 0, 0], rotation: [0, 0, half, half] }));
    const positions = Array.from(baked.positions).map((value) => Math.round(value * 1e6) / 1e6 + 0);
    expect(positions).toEqual([2, 0, 0, 2, 1, 0, 1, 0, 0]);
    expect(Array.from(baked.indices)).toEqual([0, 1, 2]);
    expect(baked.area).toBeCloseTo(0.5);
    expect(triangleArea(new Float32Array(9), new Uint32Array([0, 1, 2]))).toBe(0);
  });

  it('rechaza primitivas que no son de triángulos o con índices fuera de la malla', () => {
    expect(() => bakeNode(triangleNode({ mode: 1 }))).toThrow(BakeError);
    expect(() => bakeNode(triangleNode({ indices: [0, 1, 7] }))).toThrow('índice fuera');
    expect(() => bakeNode(triangleNode({ indices: [0, 1] }))).toThrow('índices incompletos');
  });

  it('el presupuesto de cada nivel depende de la superficie, con un mínimo por malla', () => {
    // Una malla grande y muy teselada se reduce; una pequeña no baja del mínimo.
    expect(keepRatio(1_000_000, 1, 'HIGH')).toBeCloseTo(0.25);
    expect(keepRatio(5_000, 0.0001, 'HIGH')).toBe(1);
    expect(keepRatio(100_000, 0.0001, 'MEDIUM')).toBeCloseTo(BUDGET.MEDIUM.minimum / 100_000);
    expect(keepRatio(100_000, 10, 'LOW')).toBeCloseTo(BUDGET.LOW.ratio);
    expect(keepRatio(0, 1, 'LOW')).toBe(1);
  });

  it('crea un nodo por malla, con su material, y conserva las de contexto sin estructura', async () => {
    const baked = bakeNode(triangleNode({}));
    const meshes = new Map([
      ['VH_F_left_test_organ', baked],
      ['VH_F_mystery_part', baked],
    ]);
    const nodes = [node('VH_F_left_test_organ', 'GENITAL_FEMALE')];
    const contextNodes = [context('VH_F_mystery_part')];
    const document = buildHra(meshes, nodes, contextNodes, source);
    expect(
      document
        .getRoot()
        .listMaterials()
        .map((material) => material.getName())
        .sort(),
    ).toEqual([GROUP_MATERIALS.CNS?.name, GROUP_MATERIALS.GENITAL_FEMALE?.name].sort());
    const byName = new Map(
      document
        .getRoot()
        .listNodes()
        .map((n) => [n.getName(), n]),
    );
    expect(byName.get('VH_F_left_test_organ')?.getExtras()).toMatchObject({ clave: 'FMA920002' });
    expect(byName.get('VH_F_mystery_part')?.getExtras()).toEqual({ contexto: true });

    const glb = await generateHraGlb(meshes, nodes, contextNodes, source, 'LOW');
    const report = await inspectGlb(glb);
    expect(report.meshNodes.sort()).toEqual(['VH_F_left_test_organ', 'VH_F_mystery_part']);
    expect(report.copyright).toBe('Prueba');
    expect(report.extensionsUsed).toEqual(['KHR_draco_mesh_compression']);
    expect(() => buildHra(meshes, [node('VH_F_left_test_organ', 'NADA')], [], source)).toThrow(
      'Grupo sin material: NADA.',
    );
    expect(() => buildHra(new Map(), nodes, [], source)).toThrow('Falta la malla');
  });

  it('el inventario versionado y el modelo coinciden', async () => {
    const { nodes, context: contextNodes } = await readHraNodes();
    const model = JSON.parse(await readFile(HRA_DATA_FILE, 'utf8')) as {
      nodes: HraNode[];
      context: string[];
      files: { lod: string; storage_key: string; size_bytes: number; checksum_sha256: string }[];
    };
    expect(model.nodes).toEqual(nodes);
    expect(model.context).toEqual(contextNodes.map((entry) => entry.node));
    expect(nodes).toHaveLength(832);
    for (const group of new Set([...nodes, ...contextNodes].map((entry) => entry.group))) {
      expect(GROUP_MATERIALS[group], group).toBeDefined();
    }
    expect(model.files.map((file) => file.lod)).toEqual(['HIGH', 'MEDIUM', 'LOW']);
    for (const file of model.files) {
      const bytes = await readFile(`${DEV_ASSETS_DIR}/${file.storage_key}`);
      expect(bytes.byteLength).toBe(file.size_bytes);
      expect(sha256(bytes)).toBe(file.checksum_sha256);
    }
  });
});
