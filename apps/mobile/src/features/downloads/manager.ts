/**
 * Descargas en curso y sus errores (fuera de la pantalla: siguen al salir de ella). Cada
 * descarga o borrado cambia ``revision`` para que las pantallas que muestran lo descargado se
 * actualicen.
 */
import { ApiError, type OfflinePack } from '@anatomy-lab/api-client';
import { create } from 'zustand';

import { clearCache, IntegrityError } from '../../offline/models';
import {
  downloadPack,
  NoSpaceError,
  removeAllPacks,
  removePack,
  UnsupportedPackError,
} from '../../offline/packs';
import type { ModelQuality } from '../../stores/preferences';

export type DownloadError =
  | { code: 'space'; needed: number; free: number }
  | { code: 'integrity' | 'unsupported' | 'network' }
  | { code: 'failed'; message: string };

export interface DownloadTask {
  running: boolean;
  /** De 0 a 1. */
  progress: number;
  error: DownloadError | null;
}

interface DownloadsState {
  tasks: Record<string, DownloadTask>;
  revision: number;
}

export const useDownloadsStore = create<DownloadsState>()(() => ({ tasks: {}, revision: 0 }));

export const offlineKeys = { packs: ['offline', 'packs'] as const };

function setTask(assetId: string, task: DownloadTask | null): void {
  useDownloadsStore.setState((state) => {
    const tasks = { ...state.tasks };
    if (task) tasks[assetId] = task;
    else delete tasks[assetId];
    return { tasks };
  });
}

function changed(): void {
  useDownloadsStore.setState((state) => ({ revision: state.revision + 1 }));
}

export function describeDownloadError(error: unknown): DownloadError {
  if (error instanceof NoSpaceError) {
    return { code: 'space', needed: error.needed, free: error.available };
  }
  if (error instanceof IntegrityError) return { code: 'integrity' };
  if (error instanceof UnsupportedPackError) return { code: 'unsupported' };
  if (error instanceof ApiError && error.status === 0) return { code: 'network' };
  return { code: 'failed', message: error instanceof Error ? error.message : String(error) };
}

/** Descarga o actualiza un paquete; el progreso se publica en pasos del 1 %. */
export async function startDownload(pack: OfflinePack, quality: ModelQuality): Promise<void> {
  if (useDownloadsStore.getState().tasks[pack.id]?.running) return;
  setTask(pack.id, { running: true, progress: 0, error: null });
  let shown = 0;
  try {
    await downloadPack(pack, quality, (fraction) => {
      const percent = Math.floor(fraction * 100) / 100;
      if (percent <= shown) return;
      shown = percent;
      setTask(pack.id, { running: true, progress: percent, error: null });
    });
    setTask(pack.id, null);
  } catch (error) {
    setTask(pack.id, { running: false, progress: 0, error: describeDownloadError(error) });
  } finally {
    changed();
  }
}

export function deleteDownload(assetId: string): void {
  removePack(assetId);
  setTask(assetId, null);
  changed();
}

export function deleteAllDownloads(): void {
  removeAllPacks();
  useDownloadsStore.setState({ tasks: {} });
  changed();
}

export function clearModelCache(): void {
  clearCache();
  changed();
}
