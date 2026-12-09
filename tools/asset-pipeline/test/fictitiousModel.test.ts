import { readFile } from 'node:fs/promises';

import { getBounds } from '@gltf-transform/core';
import { describe, expect, it } from 'vitest';

import {
  buildFictitiousDocument,
  FICTITIOUS_NOTICE,
  LIMB_NODES,
  mappedNodes,
  PARTS,
  unmappedNodes,
} from '../src/fictitiousModel.ts';
import { generateGlb } from '../src/generate-fictitious.ts';
import { inspectGlb, sha256 } from '../src/inspect.ts';
import { DEV_ASSETS_DIR, SEED_DATA_FILE } from '../src/paths.ts';

interface SeedData {
  files: {
    lod: string;
    storage_key: string;
    size_bytes: number;
    checksum_sha256: string;
    compression: string;
    triangles: number;
  }[];
  nodes: { node: string; structure: string; laterality: string }[];
  unmapped_nodes: string[];
}

const seed = JSON.parse(await readFile(SEED_DATA_FILE, 'utf8')) as SeedData;

/** Versión mayor de Node del proyecto (.nvmrc) y si es la que ejecuta las pruebas. */
const NODE_MAJOR = (await readFile(new URL('../../../.nvmrc', import.meta.url), 'utf8')).trim();
const REFERENCE_NODE = process.versions.node.split('.')[0] === NODE_MAJOR;

describe('modelo geométrico ficticio', () => {
  it('tiene dos miembros con las mismas piezas y nombres de nodo únicos', () => {
    const document = buildFictitiousDocument('HIGH');
    const names = document
      .getRoot()
      .listNodes()
      .map((node) => node.getName());
    expect(new Set(names).size).toBe(names.length);
    expect(names).toContain(LIMB_NODES.L);
    expect(names).toContain(LIMB_NODES.R);
    expect(mappedNodes()).toHaveLength((PARTS.length - 1) * 2);
    expect(unmappedNodes()).toEqual(['unmapped_ring_example_L', 'unmapped_ring_example_R']);
    expect(document.getRoot().getExtras()).toMatchObject({
      ficticio: true,
      aviso: FICTITIOUS_NOTICE,
    });
  });

  it('respeta la convención de ejes: el miembro izquierdo está en X positivo', () => {
    const root = buildFictitiousDocument('LOW').getRoot();
    const node = (name: string) => {
      const found = root.listNodes().find((item) => item.getName() === name);
      if (!found) throw new Error(`falta ${name}`);
      return found;
    };
    expect(getBounds(node('skin_example_L')).min[0]).toBeGreaterThan(0);
    expect(getBounds(node('skin_example_R')).max[0]).toBeLessThan(0);
    // Los vasos y nervios quedan hacia el plano medio (medial) o lateral según su pieza.
    expect(getBounds(node('artery_example_L')).min[0]).toBeLessThan(0.3);
    expect(getBounds(node('artery_example_R')).max[0]).toBeGreaterThan(-0.3);
    // El músculo B es posterior (Z negativo) al A y no lo toca.
    expect(getBounds(node('muscle_example_b_L')).max[2]).toBeLessThan(
      getBounds(node('muscle_example_L')).min[2],
    );
  });

  it('el nivel bajo tiene menos triángulos y usa compresión Draco', async () => {
    const [high, low] = await Promise.all([generateGlb('HIGH'), generateGlb('LOW')]);
    const [highReport, lowReport] = await Promise.all([inspectGlb(high), inspectGlb(low)]);
    expect(lowReport.triangles).toBeLessThan(highReport.triangles / 3);
    expect(low.byteLength).toBeLessThan(high.byteLength / 4);
    expect(lowReport.extensionsUsed).toEqual(['KHR_draco_mesh_compression']);
    expect(highReport.extensionsUsed).toEqual([]);
    expect(lowReport.meshNodes).toEqual(highReport.meshNodes);
  });
});

describe('archivos versionados', () => {
  it.each(['HIGH', 'LOW'])(
    'el GLB %s coincide con los metadatos del comando de datos',
    async (lod) => {
      const entry = seed.files.find((file) => file.lod === lod);
      expect(entry).toBeDefined();
      const bytes = new Uint8Array(await readFile(`${DEV_ASSETS_DIR}/${entry?.storage_key ?? ''}`));
      expect(bytes.byteLength).toBe(entry?.size_bytes);
      expect(sha256(bytes)).toBe(entry?.checksum_sha256);
      const report = await inspectGlb(bytes);
      expect(report.triangles).toBe(entry?.triangles);
      expect(report.extras).toMatchObject({ ficticio: true, nivelDeDetalle: lod });
      expect(report.meshNodes.sort()).toEqual(
        [...seed.nodes.map((item) => item.node), ...seed.unmapped_nodes].sort(),
      );
    },
  );

  it('los nodos mapeados del comando de datos son los del generador', () => {
    expect(seed.nodes).toEqual(mappedNodes());
    expect(seed.unmapped_nodes).toEqual(unmappedNodes());
  });

  // Los bytes dependen del motor de JavaScript: otra versión de V8 puede redondear de otra
  // forma algún cálculo de coma flotante. La referencia es la versión de Node del proyecto
  // (.nvmrc), la misma de la CI; con otra versión la comparación no es significativa.
  it.skipIf(!REFERENCE_NODE)(
    `regenerar con Node ${NODE_MAJOR} produce exactamente los mismos archivos`,
    async () => {
      for (const entry of seed.files) {
        const bytes = await generateGlb(entry.lod === 'LOW' ? 'LOW' : 'HIGH');
        expect(sha256(bytes)).toBe(entry.checksum_sha256);
      }
    },
  );
});
