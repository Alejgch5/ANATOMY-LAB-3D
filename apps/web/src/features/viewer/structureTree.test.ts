import type { StructureEntry } from '@anatomy-lab/viewer-core';
import { describe, expect, it } from 'vitest';

import { atlasRegions } from '../../test/anatomy';
import { buildStructureTree, countStructures } from './structureTree';

function entry(id: string, name: string, regions: string[]): StructureEntry {
  return {
    id,
    code: `FIC-${id}`,
    name: { es: name, en: name, la: '' },
    type: 'MUSCLE',
    layer: 'MUSCLES',
    lateralities: ['LEFT'],
    systems: ['muscular'],
    regions,
    version: 1,
    nodes: [`${id}_L`],
  };
}

const nameOf = (item: StructureEntry) => item.name.es;

describe('árbol anatómico del modelo', () => {
  it('cuelga cada estructura de su región principal y cada región de su padre', () => {
    const tree = buildStructureTree(
      [
        entry('b', 'Músculo B', ['arm']),
        entry('a', 'Músculo A', ['arm', 'forearm']),
        entry('c', 'Hueso', ['forearm']),
        entry('d', 'Plexo', ['upper-limb']),
      ],
      atlasRegions,
      nameOf,
    );
    expect(tree.map((node) => node.code)).toEqual(['upper-limb']);
    const [limb] = tree;
    expect(limb?.structures.map(nameOf)).toEqual(['Plexo']);
    expect(limb?.children.map((node) => node.code)).toEqual(['arm', 'forearm']);
    expect(limb?.children[0]?.structures.map(nameOf)).toEqual(['Músculo A', 'Músculo B']);
    expect(limb ? countStructures(limb) : 0).toBe(4);
  });

  it('agrupa las estructuras sin región y tolera un catálogo que aún no ha llegado', () => {
    const tree = buildStructureTree(
      [entry('x', 'Sin región', []), entry('y', 'Brazo', ['arm'])],
      undefined,
      nameOf,
    );
    expect(tree.map((node) => node.code).sort()).toEqual(['', 'arm']);
    expect(tree.every((node) => node.region === null)).toBe(true);
  });
});
