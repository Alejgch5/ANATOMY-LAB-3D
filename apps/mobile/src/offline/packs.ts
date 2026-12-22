/**
 * Paquetes sin conexión (ADR 0043): descarga con comprobación del SHA-256, actualización de
 * solo lo que cambió, gestión del espacio y borrado.
 *
 * Un paquete es un modelo 3D (un nivel de detalle) con el contenido de sus estructuras y
 * actividades. El modelo se guarda en la misma carpeta que la caché del visor: si ya se abrió
 * con la misma versión, no se vuelve a descargar.
 */
import type { OfflinePack, OfflinePackContent } from '@anatomy-lab/api-client';
import { Paths } from 'expo-file-system';

import { publicClient, unwrap } from '../services/http';
import type { ModelQuality } from '../stores/preferences';
import { forgetLoadedContent, packContent } from './content';
import {
  type CachedModel,
  cacheSize,
  chooseModelFile,
  downloadModelFile,
  IntegrityError,
  readCache,
  writeLocalManifest,
} from './models';
import {
  deleteFolder,
  deletePath,
  ensureParent,
  fileAt,
  modelFolder,
  type PackRecord,
  readIndex,
  type StoredFile,
  writeIndex,
} from './storage';

/** Versión del formato del contenido que entiende esta versión de la app. */
export const SUPPORTED_FORMAT = 1;
/** Espacio que debe quedar libre después de una descarga. */
export const SPACE_MARGIN = 50 * 1024 * 1024;

export class NoSpaceError extends Error {
  constructor(
    readonly needed: number,
    readonly available: number,
  ) {
    super(`No hay espacio: hacen falta ${needed} bytes y quedan ${available}.`);
    this.name = 'NoSpaceError';
  }
}

export class UnsupportedPackError extends Error {
  constructor() {
    super('El formato del paquete es más nuevo que el de la app.');
    this.name = 'UnsupportedPackError';
  }
}

export type PackFile = OfflinePack['files'][number];

/**
 * - available: no está descargado;
 * - current: descargado y al día;
 * - outdated: hay contenido o modelo nuevo en el servidor;
 * - unsupported: la app necesita actualizarse para leerlo.
 */
export type PackStatus = 'available' | 'current' | 'outdated' | 'unsupported';

export interface PackPlan {
  /** Archivo del modelo: el nivel ya descargado, o el preferido si es nuevo. */
  file: PackFile | null;
  contentChanged: boolean;
  modelChanged: boolean;
  /** Bytes que hay que descargar (sin comprimir, como cota superior). */
  bytes: number;
}

export function planPack(
  pack: OfflinePack,
  record: PackRecord | undefined,
  quality: ModelQuality,
): PackPlan {
  const kept = record ? pack.files.find((file) => file.lod === record.lod && file.url) : undefined;
  const file = kept ?? chooseModelFile(pack.files, quality);
  const contentChanged = record?.contentVersion !== pack.content_version;
  const expected = file?.checksum_sha256?.toLowerCase() ?? null;
  const modelChanged =
    !record ||
    record.assetVersion !== pack.asset_version ||
    record.lod !== file?.lod ||
    (expected !== null && expected !== record.model.sha256);
  const bytes =
    (contentChanged ? pack.content_bytes : 0) + (modelChanged ? (file?.size_bytes ?? 0) : 0);
  return { file, contentChanged, modelChanged, bytes };
}

export function packStatus(
  pack: OfflinePack,
  record: PackRecord | undefined,
  quality: ModelQuality,
): PackStatus {
  if (pack.format_version !== SUPPORTED_FORMAT) return 'unsupported';
  if (!record) return 'available';
  const plan = planPack(pack, record, quality);
  return plan.contentChanged || plan.modelChanged ? 'outdated' : 'current';
}

/** Paquetes que ofrece el servidor. */
export async function fetchPacks(): Promise<OfflinePack[]> {
  return unwrap(publicClient.GET('/api/v1/offline/packs/'));
}

const contentPath = (pack: OfflinePack) => `packs/${pack.id}/content-${pack.content_version}.json`;

/** Descarga el contenido y comprueba que su SHA-256 es la versión anunciada. */
async function downloadContent(
  pack: OfflinePack,
): Promise<{ stored: StoredFile; content: OfflinePackContent }> {
  const text = await unwrap(
    publicClient.GET('/api/v1/offline/packs/{id}/content/', {
      params: { path: { id: pack.id } },
      parseAs: 'text',
    }),
  );
  const path = contentPath(pack);
  const temporary = ensureParent(`${path}.part`);
  temporary.writeSync(text);
  const sha256 = await temporary.digest('SHA-256');
  if (sha256 !== pack.content_version) {
    temporary.delete();
    throw new IntegrityError(path);
  }
  const target = fileAt(path);
  if (target.exists) target.delete();
  await temporary.move(target);
  const content = JSON.parse(text) as OfflinePackContent;
  if (content.format_version !== SUPPORTED_FORMAT) {
    deletePath(path);
    throw new UnsupportedPackError();
  }
  return { stored: { path, size: fileAt(path).size, sha256 }, content };
}

/** Archivos que usa la caché del visor para este modelo (no se borran con el paquete). */
function cachedPaths(cached: CachedModel | undefined): Set<string> {
  return new Set(cached ? [cached.model.path, cached.manifest.path] : []);
}

/** Borra los archivos de un paquete que ya no usa ni el paquete nuevo ni la caché. */
function deleteUnused(previous: PackRecord, keep: PackRecord | null): void {
  const kept = new Set(keep ? [keep.content.path, keep.model.path, keep.manifest.path] : []);
  const cached = readCache()[previous.assetId];
  const cachedFiles = cachedPaths(cached);
  if (!kept.has(previous.content.path)) deletePath(previous.content.path);
  const folder = modelFolder(previous.assetId, previous.assetVersion);
  const folderInUse =
    (keep && modelFolder(keep.assetId, keep.assetVersion) === folder) ||
    cached?.version === previous.assetVersion;
  if (!folderInUse) {
    deleteFolder(folder);
    return;
  }
  for (const path of [previous.model.path, previous.manifest.path]) {
    if (!kept.has(path) && !cachedFiles.has(path)) deletePath(path);
  }
}

/**
 * Descarga un paquete o lo actualiza (solo lo que cambió). Comprueba antes que hay espacio y
 * que la app entiende su formato; el índice solo cambia cuando todo se ha descargado bien.
 */
export async function downloadPack(
  pack: OfflinePack,
  quality: ModelQuality,
  onProgress?: (fraction: number) => void,
  signal?: AbortSignal,
): Promise<PackRecord> {
  if (pack.format_version !== SUPPORTED_FORMAT) throw new UnsupportedPackError();
  const previous = readIndex().packs[pack.id];
  const plan = planPack(pack, previous, quality);
  const file = plan.file;
  if (!file) throw new Error('El paquete no tiene un archivo de modelo descargable.');
  const available = Paths.availableDiskSpace;
  if (plan.bytes + SPACE_MARGIN > available) throw new NoSpaceError(plan.bytes, available);

  const total = Math.max(plan.bytes, 1);
  const contentBytes = plan.contentChanged ? pack.content_bytes : 0;
  const modelBytes = plan.modelChanged ? (file.size_bytes ?? 0) : 0;
  // Si el contenido no cambió se reutiliza el guardado (si sigue en el disco).
  const reused = previous && !plan.contentChanged ? await packContent(previous) : null;
  const { stored: contentFile, content } =
    previous && reused
      ? { stored: previous.content, content: reused }
      : await downloadContent(pack);
  onProgress?.(contentBytes / total);
  const model = await downloadModelFile(
    pack.id,
    pack.asset_version,
    file,
    (fraction) => onProgress?.((contentBytes + fraction * modelBytes) / total),
    signal,
  );
  const manifest = writeLocalManifest(content.manifest, file, model);
  const record: PackRecord = {
    assetId: pack.id,
    title: pack.title,
    assetVersion: pack.asset_version,
    contentVersion: pack.content_version,
    lod: file.lod,
    content: contentFile,
    model,
    manifest,
    structures: pack.structures,
    activities: pack.activities,
    isFictitious: pack.is_fictitious,
    provenance: {
      code: pack.provenance.code,
      license: pack.provenance.license,
      licenseUrl: pack.provenance.license_url,
      attribution: pack.provenance.attribution,
    },
    downloadedAt: new Date().toISOString(),
  };
  const index = readIndex();
  index.packs[pack.id] = record;
  writeIndex(index);
  if (previous) deleteUnused(previous, record);
  forgetLoadedContent();
  onProgress?.(1);
  return record;
}

/** Borra un paquete del dispositivo (lo que use la caché del visor se queda en ella). */
export function removePack(assetId: string): void {
  const index = readIndex();
  const record = index.packs[assetId];
  if (!record) return;
  delete index.packs[assetId];
  writeIndex(index);
  deleteUnused(record, null);
  deleteFolder(`packs/${assetId}`);
  forgetLoadedContent();
}

export function removeAllPacks(): void {
  for (const assetId of Object.keys(readIndex().packs)) removePack(assetId);
}

export function packSize(record: PackRecord): number {
  return record.content.size + record.model.size + record.manifest.size;
}

export interface StorageUsage {
  packs: number;
  cache: number;
  free: number;
}

export function storageUsage(): StorageUsage {
  const packs = Object.values(readIndex().packs).reduce(
    (total, record) => total + packSize(record),
    0,
  );
  return { packs, cache: cacheSize(), free: Paths.availableDiskSpace };
}
