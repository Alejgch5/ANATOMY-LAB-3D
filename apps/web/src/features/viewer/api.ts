import type { AnatomicalAsset, AssetManifest } from '@anatomy-lab/api-client';
import { useQuery } from '@tanstack/react-query';

import { apiClient } from '../../services/apiClient';
import { unwrap } from '../../services/http';
import { CONTENT_STALE_MS } from '../atlas/api';

// Catálogos, fichas y relaciones están en ../atlas/api (compartidos con el atlas).
export const viewerKeys = {
  assets: ['anatomy', 'assets'] as const,
  manifest: (id: string) => ['anatomy', 'assets', id, 'manifest'] as const,
};

export async function fetchAssets(): Promise<AnatomicalAsset[]> {
  const page = await unwrap(
    // Solo modelos 3D: las imágenes de la biblioteca no se abren en el visor.
    apiClient.GET('/api/v1/anatomy/assets/', {
      params: { query: { type: 'MODEL_3D', page_size: 50 } },
    }),
  );
  return page.results;
}

export function useAssets() {
  return useQuery({
    queryKey: viewerKeys.assets,
    queryFn: fetchAssets,
    staleTime: CONTENT_STALE_MS,
  });
}

export interface TimedManifest {
  manifest: AssetManifest;
  /** Tiempo de respuesta de la API (métrica de la sección 18). */
  durationMs: number;
}

export async function fetchManifest(id: string): Promise<TimedManifest> {
  const start = performance.now();
  const manifest = await unwrap(
    apiClient.GET('/api/v1/anatomy/assets/{id}/manifest/', { params: { path: { id } } }),
  );
  return { manifest, durationMs: performance.now() - start };
}

export function useManifest(id: string) {
  return useQuery({
    queryKey: viewerKeys.manifest(id),
    queryFn: () => fetchManifest(id),
    staleTime: CONTENT_STALE_MS,
  });
}
