import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';

import { UNASSIGNED } from '../src/layers';
import { ModelRegistry } from '../src/managers/ModelRegistry';
import { IDS, makeManifest, makeModel, manifestNode } from './helpers';

describe('ModelRegistry', () => {
  it('relaciona los nodos del manifiesto con mallas, también a través de grupos', () => {
    const model = makeModel();
    const registry = new ModelRegistry();
    registry.build(makeManifest(), model);
    expect(registry.ids().sort()).toEqual([IDS.skin, IDS.muscle, IDS.bone].sort());
    expect(registry.meshesOf(IDS.muscle).map((mesh) => mesh.name)).toEqual([
      'muscle_example_L',
      'muscle_example_R',
    ]);
    expect(
      registry
        .meshesOf(IDS.bone)
        .map((mesh) => mesh.name)
        .sort(),
    ).toEqual(['bone_example_head', 'bone_example_shaft']);
    expect(registry.entry(IDS.muscle)).toMatchObject({
      lateralities: ['LEFT', 'RIGHT'],
      nodes: ['muscle_example_L', 'muscle_example_R'],
      layer: 'MUSCLES',
    });
    expect(registry.missingNodes).toEqual(['missing_node']);
    expect(registry.unmappedNodes).toEqual(['context_mesh']);
    expect(registry.contextMeshes().map((mesh) => mesh.name)).toEqual(['context_mesh']);
    expect(registry.structures.map((entry) => entry.name.es)).toEqual([
      'Hueso ficticio',
      'Músculo ficticio',
      'Piel ficticia',
    ]);
    expect(registry.structureOf(model.getObjectByName('bone_example_head'))).toBe(IDS.bone);
    expect(registry.structureOf(model.getObjectByName('context_mesh'))).toBeNull();
    expect(registry.structureOf(null)).toBeNull();
    expect(registry.layerOf(IDS.skin)).toBe('SKIN');
    expect(registry.layerOf('desconocida')).toBe(UNASSIGNED);
    expect(registry.presentLayers().sort()).toEqual(
      ['BONES', 'MUSCLES', 'SKIN', UNASSIGNED].sort(),
    );
    expect(registry.has(IDS.nerve)).toBe(false);
    expect(registry.mappedMeshes()).toHaveLength(5);
    expect(registry.meshesOf('desconocida')).toEqual([]);
  });

  it('cada malla pertenece al nodo mapeado más profundo y los nombres se normalizan', () => {
    const model = makeModel();
    const head = model.getObjectByName('bone_example_head');
    if (head) head.name = 'Nervio_ficticio1'; // así deja GLTFLoader «Nervio ficticio.1»
    const manifest = makeManifest({
      nodes: [
        manifestNode('bone_example', IDS.bone, { layer: 'BONES', type: 'BONE' }),
        manifestNode('Nervio ficticio.1', IDS.nerve, { layer: 'NERVES', type: 'NERVE' }),
        manifestNode('nodo_sin_capa', IDS.skin, { layer: null }),
      ],
    });
    const registry = new ModelRegistry();
    registry.build(manifest, model);
    expect(registry.meshesOf(IDS.nerve).map((mesh) => mesh.name)).toEqual(['Nervio_ficticio1']);
    expect(registry.meshesOf(IDS.bone).map((mesh) => mesh.name)).toEqual(['bone_example_shaft']);
    expect(registry.missingNodes).toEqual(['nodo_sin_capa']);
    expect(registry.unmappedNodes).toHaveLength(4);
  });

  it('una estructura sin capa conocida cae en la capa sin asignar', () => {
    const model = makeModel();
    const registry = new ModelRegistry();
    registry.build(
      makeManifest({ nodes: [manifestNode('skin_example', IDS.skin, { layer: null })] }),
      model,
    );
    expect(registry.entry(IDS.skin)?.layer).toBeNull();
    expect(registry.layerOf(IDS.skin)).toBe(UNASSIGNED);
  });

  it('calcula cajas y centros y se vacía sin dejar marcas en el modelo', () => {
    const model = makeModel();
    const registry = new ModelRegistry();
    registry.build(makeManifest(), model);
    expect(registry.center(IDS.muscle)?.x).toBeCloseTo(0);
    const left = registry.meshesOf(IDS.muscle)[0];
    if (left) left.visible = false;
    expect(registry.box([IDS.muscle], true).getCenter(new Vector3()).x).toBeCloseTo(-0.5);
    expect(registry.box([IDS.muscle]).getCenter(new Vector3()).x).toBeCloseTo(0);
    expect(registry.center('desconocida')).toBeNull();
    expect(registry.instanceCenters(IDS.muscle).map((center) => Math.round(center.x * 10))).toEqual(
      [5, -5],
    );
    expect(registry.instanceCenters('desconocida')).toEqual([]);
    registry.build(makeManifest(), model); // reconstruir no duplica
    expect(registry.mappedMeshes()).toHaveLength(5);
    registry.clear();
    expect(registry.ids()).toEqual([]);
    expect(registry.contextMeshes()).toEqual([]);
    expect(model.getObjectByName('skin_example')?.userData.structureId).toBeUndefined();
  });
});
