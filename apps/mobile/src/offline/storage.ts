/**
 * Organización del almacenamiento de la app en la carpeta de documentos (ADR 0043):
 *
 *   anatomy-lab/
 *     viewer-<hash>.html                    página del visor (ADR 0041)
 *     index.json                            paquetes descargados (PackIndex)
 *     packs/<modelo>/content-<versión>.json contenido del paquete
 *     models/<modelo>/<versión>/<lod>.glb   archivos del modelo
 *     models/<modelo>/<versión>/manifest.json  manifiesto local (URL relativas a la página)
 *     cache.json                            modelos abiertos sin descargar (caché con límite)
 *     sync/<usuario>.json                   progreso pendiente de sincronizar
 *
 * Las rutas que se guardan son relativas a anatomy-lab/: en iOS la ruta absoluta de la app
 * puede cambiar al actualizarla.
 */
import type { OfflinePackFile } from '@anatomy-lab/api-client';
import { Directory, File, Paths } from 'expo-file-system';

export const ROOT_NAME = 'anatomy-lab';

export interface StoredFile {
  /** Ruta relativa a anatomy-lab/. */
  path: string;
  size: number;
  sha256: string | null;
}

export interface PackRecord {
  assetId: string;
  title: string;
  assetVersion: string;
  contentVersion: string;
  lod: OfflinePackFile['lod'];
  content: StoredFile;
  model: StoredFile;
  manifest: StoredFile;
  structures: number;
  activities: number;
  isFictitious: boolean;
  provenance: { code: string; license: string; licenseUrl: string | null; attribution: string };
  downloadedAt: string;
}

export interface PackIndex {
  version: 1;
  packs: Record<string, PackRecord>;
}

export function rootDirectory(): Directory {
  const root = new Directory(Paths.document, ROOT_NAME);
  root.create({ intermediates: true, idempotent: true });
  return root;
}

export function fileAt(path: string): File {
  return new File(rootDirectory(), path);
}

/** Crea la carpeta de un archivo (y las intermedias) si no existe. */
export function ensureParent(path: string): File {
  const file = fileAt(path);
  const folder = path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '';
  if (folder)
    new Directory(rootDirectory(), folder).create({ intermediates: true, idempotent: true });
  return file;
}

export function readJson<T>(path: string): T | null {
  const file = fileAt(path);
  if (!file.exists) return null;
  try {
    return JSON.parse(file.textSync()) as T;
  } catch {
    return null;
  }
}

export function writeJson(path: string, value: unknown): void {
  ensureParent(path).writeSync(JSON.stringify(value));
}

export function deletePath(path: string): void {
  const file = fileAt(path);
  if (file.exists) file.delete();
}

export function deleteFolder(path: string): void {
  const folder = new Directory(rootDirectory(), path);
  if (folder.exists) folder.delete();
}

export function folderSize(path: string): number {
  const folder = new Directory(rootDirectory(), path);
  return folder.exists ? (folder.size ?? 0) : 0;
}

const INDEX = 'index.json';

export function readIndex(): PackIndex {
  const index = readJson<PackIndex>(INDEX);
  return index?.version === 1 ? index : { version: 1, packs: {} };
}

export function writeIndex(index: PackIndex): void {
  writeJson(INDEX, index);
}

export function modelFolder(assetId: string, version: string): string {
  return `models/${assetId}/${version}`;
}
