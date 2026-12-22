/**
 * Archivos de los modelos 3D en el dispositivo (ADR 0041 y 0043): descarga con progreso,
 * comprobación del SHA-256 del manifiesto y manifiesto local para la página del visor, con
 * URL relativas a ella. Lo usan el visor (modelos en caché) y las descargas sin conexión.
 */
import type { AssetManifest, OfflinePackFile } from '@anatomy-lab/api-client';
import { File } from 'expo-file-system';

import { appConfig } from '../services/appConfig';
import { absoluteAssetUrl } from '../services/config';
import type { ModelQuality } from '../stores/preferences';
import {
  deleteFolder,
  ensureParent,
  fileAt,
  modelFolder,
  readIndex,
  readJson,
  type StoredFile,
  writeJson,
} from './storage';

export type Lod = OfflinePackFile['lod'];

/** Orden de preferencia de los niveles de detalle según el ajuste del usuario. */
export const LOD_PREFERENCE: Readonly<Record<ModelQuality, readonly Lod[]>> = {
  LOW: ['LOW', 'MEDIUM', 'HIGH'],
  MEDIUM: ['MEDIUM', 'LOW', 'HIGH'],
};

/** Modelos abiertos sin descargar que se conservan (los más recientes). */
export const CACHE_KEEP = 2;

export class IntegrityError extends Error {
  constructor(path: string) {
    super(`El archivo ${path} no coincide con su suma SHA-256.`);
    this.name = 'IntegrityError';
  }
}

export function chooseModelFile(
  files: readonly OfflinePackFile[],
  quality: ModelQuality,
): OfflinePackFile | null {
  for (const lod of LOD_PREFERENCE[quality]) {
    const file = files.find(
      (item) => item.lod === lod && item.url && (item.format === 'GLB' || item.format === 'GLTF'),
    );
    if (file) return file;
  }
  return null;
}

export function modelPath(assetId: string, version: string, lod: Lod): string {
  return `${modelFolder(assetId, version)}/${lod.toLowerCase()}.glb`;
}

/**
 * Descarga el archivo si no está ya (con su suma correcta) y lo comprueba. Se descarga a un
 * archivo temporal que solo sustituye al definitivo si la suma coincide.
 */
export async function downloadModelFile(
  assetId: string,
  version: string,
  file: OfflinePackFile,
  onProgress?: (fraction: number) => void,
  signal?: AbortSignal,
): Promise<StoredFile> {
  const path = modelPath(assetId, version, file.lod);
  const expected = file.checksum_sha256?.toLowerCase() ?? null;
  const target = ensureParent(path);
  if (target.exists && expected && (await target.digest('SHA-256')) === expected) {
    onProgress?.(1);
    return { path, size: target.size, sha256: expected };
  }
  const temporary = ensureParent(`${path}.part`);
  if (temporary.exists) temporary.delete();
  await File.downloadFileAsync(absoluteAssetUrl(appConfig(), file.url ?? ''), temporary, {
    idempotent: true,
    signal,
    onProgress: ({ bytesWritten, totalBytes }) =>
      onProgress?.(totalBytes > 0 ? Math.min(1, bytesWritten / totalBytes) : 0),
  });
  if (expected && (await temporary.digest('SHA-256')) !== expected) {
    temporary.delete();
    throw new IntegrityError(path);
  }
  if (target.exists) target.delete();
  await temporary.move(target);
  const stored = fileAt(path);
  return { path, size: stored.size, sha256: expected };
}

/** Manifiesto local: el del servidor con el archivo descargado (URL relativa a la página). */
export function writeLocalManifest(
  manifest: AssetManifest,
  file: OfflinePackFile,
  stored: StoredFile,
): StoredFile {
  const local: AssetManifest = {
    ...manifest,
    asset: {
      ...manifest.asset,
      lods: [file.lod],
      files: [{ ...file, url: stored.path, size_bytes: stored.size, checksum_sha256: null }],
    },
  };
  const path = `${modelFolder(manifest.asset.id, manifest.asset.version)}/manifest-${file.lod.toLowerCase()}.json`;
  writeJson(path, local);
  return { path, size: fileAt(path).size, sha256: null };
}

// --- Caché de modelos abiertos sin descargar ---------------------------------------------------

export interface CachedModel {
  assetId: string;
  version: string;
  lod: Lod;
  manifest: StoredFile;
  model: StoredFile;
  lastUsed: string;
}

const CACHE = 'cache.json';

export function readCache(): Record<string, CachedModel> {
  return readJson<Record<string, CachedModel>>(CACHE) ?? {};
}

/** Carpetas de modelos que usan las descargas (no se borran al vaciar la caché). */
function pinnedFolders(): Set<string> {
  return new Set(
    Object.values(readIndex().packs).map((pack) => modelFolder(pack.assetId, pack.assetVersion)),
  );
}

export function rememberCachedModel(entry: CachedModel, keep = CACHE_KEEP): void {
  const cache = { ...readCache(), [entry.assetId]: entry };
  const ordered = Object.values(cache).sort((a, b) => b.lastUsed.localeCompare(a.lastUsed));
  const pinned = pinnedFolders();
  for (const old of ordered.slice(keep)) {
    delete cache[old.assetId];
    const folder = modelFolder(old.assetId, old.version);
    if (!pinned.has(folder)) deleteFolder(folder);
  }
  writeJson(CACHE, cache);
}

export function cachedModel(assetId: string): CachedModel | null {
  const entry = readCache()[assetId];
  if (!entry || !fileAt(entry.model.path).exists || !fileAt(entry.manifest.path).exists)
    return null;
  return entry;
}

export function cacheSize(): number {
  return Object.values(readCache()).reduce(
    (total, entry) => total + entry.model.size + entry.manifest.size,
    0,
  );
}

export function clearCache(): void {
  const pinned = pinnedFolders();
  for (const entry of Object.values(readCache())) {
    const folder = modelFolder(entry.assetId, entry.version);
    if (!pinned.has(folder)) deleteFolder(folder);
  }
  writeJson(CACHE, {});
}
