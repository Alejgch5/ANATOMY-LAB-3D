/**
 * Inspección de archivos GLB: nodos, triángulos, extensiones, tamaño y SHA-256.
 *
 *   pnpm --filter @anatomy-lab/asset-tools inspect ruta/al/modelo.glb [...]
 *
 * Sirve para rellenar los metadatos de AssetFile (tamaño y suma) y para revisar que los
 * nombres de nodo coinciden con el mapeo del manifiesto antes de aprobar un activo.
 */
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

import { getBounds } from '@gltf-transform/core';

import { createIO } from './io.ts';

export interface NodeReport {
  name: string;
  triangles: number;
  vertices: number;
}

export interface GlbReport {
  bytes: number;
  sha256: string;
  generator: string;
  copyright: string;
  extensionsUsed: string[];
  extras: Record<string, unknown>;
  nodes: NodeReport[];
  meshNodes: string[];
  triangles: number;
  vertices: number;
  bounds: { min: number[]; max: number[] } | null;
}

export function sha256(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex');
}

export async function inspectGlb(bytes: Uint8Array): Promise<GlbReport> {
  const io = await createIO();
  const document = await io.readBinary(bytes);
  const root = document.getRoot();
  const nodes = root.listNodes().map((node) => {
    let triangles = 0;
    let vertices = 0;
    for (const primitive of node.getMesh()?.listPrimitives() ?? []) {
      const count = primitive.getAttribute('POSITION')?.getCount() ?? 0;
      vertices += count;
      triangles += (primitive.getIndices()?.getCount() ?? count) / 3;
    }
    return { name: node.getName(), triangles, vertices };
  });
  const scene = root.getDefaultScene() ?? root.listScenes()[0];
  const bounds = scene ? getBounds(scene) : null;
  return {
    bytes: bytes.byteLength,
    sha256: sha256(bytes),
    generator: root.getAsset().generator ?? '',
    copyright: root.getAsset().copyright ?? '',
    extensionsUsed: root.listExtensionsUsed().map((extension) => extension.extensionName),
    extras: root.getExtras(),
    nodes,
    meshNodes: root
      .listNodes()
      .filter((node) => node.getMesh())
      .map((node) => node.getName()),
    triangles: nodes.reduce((total, node) => total + node.triangles, 0),
    vertices: nodes.reduce((total, node) => total + node.vertices, 0),
    bounds: bounds ? { min: [...bounds.min], max: [...bounds.max] } : null,
  };
}

async function main(paths: string[]): Promise<void> {
  if (paths.length === 0) {
    console.error('Uso: inspect <archivo.glb> [...]');
    process.exitCode = 1;
    return;
  }
  for (const path of paths) {
    const report = await inspectGlb(new Uint8Array(await readFile(path)));
    console.log(JSON.stringify({ path, ...report }, null, 2));
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  await main(process.argv.slice(2));
}
