/**
 * Modelo que abre el visor: el de un paquete descargado si lo hay; si no, se descarga el nivel
 * de detalle preferido a la caché y, sin conexión, se usa el de la caché (ADR 0041 y 0043).
 */
import type { AssetManifest } from '@anatomy-lab/api-client';

import { isNetworkError, OfflineUnavailableError } from '../../offline/fallback';
import {
  cachedModel,
  chooseModelFile,
  downloadModelFile,
  rememberCachedModel,
  writeLocalManifest,
} from '../../offline/models';
import { readIndex, readJson } from '../../offline/storage';
import { publicClient, unwrap } from '../../services/http';
import type { ModelQuality } from '../../stores/preferences';

export interface ViewerModel {
  /** Ruta del manifiesto local, relativa a la página del visor. */
  manifestPath: string;
  manifest: AssetManifest;
  source: 'pack' | 'cache' | 'download';
}

export class NoModelFileError extends Error {
  constructor() {
    super('El modelo no tiene un archivo que se pueda abrir en el móvil.');
    this.name = 'NoModelFileError';
  }
}

function local(path: string, source: ViewerModel['source']): ViewerModel | null {
  const manifest = readJson<AssetManifest>(path);
  return manifest ? { manifestPath: path, manifest, source } : null;
}

export async function prepareViewerModel(
  assetId: string,
  quality: ModelQuality,
  onProgress?: (fraction: number) => void,
): Promise<ViewerModel> {
  const pack = readIndex().packs[assetId];
  if (pack) {
    const fromPack = local(pack.manifest.path, 'pack');
    if (fromPack) return fromPack;
  }
  let manifest: AssetManifest;
  try {
    manifest = await unwrap(
      publicClient.GET('/api/v1/anatomy/assets/{id}/manifest/', {
        params: { path: { id: assetId } },
      }),
    );
  } catch (error) {
    if (!isNetworkError(error)) throw error;
    const cached = cachedModel(assetId);
    const fromCache = cached ? local(cached.manifest.path, 'cache') : null;
    if (fromCache) return fromCache;
    throw new OfflineUnavailableError();
  }
  const file = chooseModelFile(manifest.asset.files, quality);
  if (!file) throw new NoModelFileError();
  const model = await downloadModelFile(assetId, manifest.asset.version, file, onProgress);
  const localManifest = writeLocalManifest(manifest, file, model);
  rememberCachedModel({
    assetId,
    version: manifest.asset.version,
    lod: file.lod,
    manifest: localManifest,
    model,
    lastUsed: new Date().toISOString(),
  });
  return { manifestPath: localManifest.path, manifest, source: 'download' };
}
