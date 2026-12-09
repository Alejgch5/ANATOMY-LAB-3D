import { describe, expect, it } from 'vitest';

import { atlasRegions } from '../../test/anatomy';
import { regionPath, regionTree, subregions } from './regions';

describe('árbol de regiones', () => {
  it('construye el árbol por display_order con las regiones sin padre como raíces', () => {
    const tree = regionTree(atlasRegions);
    expect(tree.map((node) => node.region.code)).toEqual(['upper-limb', 'head']);
    expect(tree[0]?.children.map((node) => node.region.code)).toEqual(['arm', 'forearm']);
  });

  it('trata como raíz una región cuyo padre no está en el catálogo', () => {
    const orphan = { ...atlasRegions[1]!, code: 'orphan', parent: 'missing' };
    expect(regionTree([orphan]).map((node) => node.region.code)).toEqual(['orphan']);
  });

  it('da la ruta desde la raíz y las subregiones directas', () => {
    expect(regionPath(atlasRegions, 'arm').map((region) => region.code)).toEqual([
      'upper-limb',
      'arm',
    ]);
    expect(regionPath(atlasRegions, 'nope')).toEqual([]);
    expect(subregions(atlasRegions, 'upper-limb').map((region) => region.code)).toEqual([
      'arm',
      'forearm',
    ]);
  });

  it('no entra en bucle si el catálogo tiene un ciclo', () => {
    const a = { ...atlasRegions[0]!, code: 'a', parent: 'b' };
    const b = { ...atlasRegions[0]!, code: 'b', parent: 'a' };
    expect(regionPath([a, b], 'a').map((region) => region.code)).toEqual(['b', 'a']);
  });
});
