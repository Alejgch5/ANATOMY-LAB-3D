/**
 * Genera el modelo geométrico FICTICIO en dos niveles de detalle:
 *
 *   - HIGH: sin comprimir, más segmentos.
 *   - LOW: menos segmentos y geometría comprimida con Draco.
 *
 *   pnpm --filter @anatomy-lab/asset-tools generate:fictitious
 *
 * Hay que ejecutarlo con la versión de Node del proyecto (.nvmrc): otra versión de V8 puede
 * producir bytes distintos y la CI, que usa esa versión, rechazaría los archivos.
 *
 * Escribe los GLB y el esquema PNG de la biblioteca en apps/web/dev-assets/ y los
 * metadatos que usa seed_fictitious_content (tamaño, SHA-256, nodos mapeados y leyenda).
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { pathToFileURL } from 'node:url';

import { dedup, draco, prune, weld } from '@gltf-transform/functions';

import {
  buildFictitiousDocument,
  type Detail,
  FICTITIOUS_NOTICE,
  mappedNodes,
  unmappedNodes,
} from './fictitiousModel.ts';
import { fictitiousDiagramPng, IMAGE_HEIGHT, IMAGE_WIDTH, LEGEND } from './fictitiousImage.ts';
import { inspectGlb, sha256 } from './inspect.ts';
import { createIO } from './io.ts';
import { DEV_ASSETS_DIR, FICTITIOUS_STORAGE_PREFIX, SEED_DATA_FILE } from './paths.ts';

export interface GeneratedFile {
  lod: Detail;
  storage_key: string;
  size_bytes: number;
  checksum_sha256: string;
  compression: string;
  triangles: number;
}

export interface GeneratedImage {
  storage_key: string;
  size_bytes: number;
  checksum_sha256: string;
  width: number;
  height: number;
  legend: { key: string; structure: string }[];
}

export const IMAGE_STORAGE_KEY = `${FICTITIOUS_STORAGE_PREFIX}/esquema-anterior.png`;

export async function generateImage(): Promise<GeneratedImage> {
  const bytes = fictitiousDiagramPng();
  const path = `${DEV_ASSETS_DIR}/${IMAGE_STORAGE_KEY}`;
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, bytes);
  return {
    storage_key: IMAGE_STORAGE_KEY,
    size_bytes: bytes.byteLength,
    checksum_sha256: sha256(bytes),
    width: IMAGE_WIDTH,
    height: IMAGE_HEIGHT,
    legend: LEGEND.map(({ key, structure }) => ({ key, structure })),
  };
}

export async function generateGlb(detail: Detail): Promise<Uint8Array> {
  const io = await createIO();
  const document = buildFictitiousDocument(detail);
  await document.transform(
    weld(),
    dedup(),
    prune(),
    ...(detail === 'LOW'
      ? [draco({ method: 'edgebreaker', quantizePosition: 14, quantizeNormal: 10 })]
      : []),
  );
  return io.writeBinary(document);
}

export async function generateAll(): Promise<GeneratedFile[]> {
  const files: GeneratedFile[] = [];
  for (const detail of ['HIGH', 'LOW'] as const) {
    const bytes = await generateGlb(detail);
    const storageKey = `${FICTITIOUS_STORAGE_PREFIX}/modelo-${detail.toLowerCase()}.glb`;
    const path = `${DEV_ASSETS_DIR}/${storageKey}`;
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, bytes);
    const report = await inspectGlb(bytes);
    files.push({
      lod: detail,
      storage_key: storageKey,
      size_bytes: bytes.byteLength,
      checksum_sha256: sha256(bytes),
      compression: detail === 'LOW' ? 'draco' : '',
      triangles: report.triangles,
    });
  }
  const seed = {
    _aviso:
      'Generado por tools/asset-pipeline (pnpm --filter @anatomy-lab/asset-tools generate:fictitious). No editar a mano.',
    aviso: FICTITIOUS_NOTICE,
    files,
    nodes: mappedNodes(),
    unmapped_nodes: unmappedNodes(),
    images: [await generateImage()],
  };
  await writeFile(SEED_DATA_FILE, `${JSON.stringify(seed, null, 2)}\n`);
  return files;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  for (const file of await generateAll()) {
    console.log(
      `${file.lod.padEnd(4)} ${file.storage_key} · ${(file.size_bytes / 1024).toFixed(1)} KiB · ` +
        `${file.triangles} triángulos · sha256 ${file.checksum_sha256}`,
    );
  }
  console.log(`Metadatos para seed_fictitious_content: ${SEED_DATA_FILE}`);
}
