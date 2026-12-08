import type {
  AnatomicalAsset,
  AnatomicalRegion,
  AnatomicalSystem,
  AssetManifest,
  StructureCard,
  StructureRelation,
} from '@anatomy-lab/api-client';
import { useQuery } from '@tanstack/react-query';

import { apiClient } from '../../services/apiClient';
import { unwrap } from '../../services/http';

/** El contenido publicado cambia poco: se reutiliza durante cinco minutos. */
const CONTENT_STALE_MS = 5 * 60_000;

export const viewerKeys = {
  assets: ['anatomy', 'assets'] as const,
  manifest: (id: string) => ['anatomy', 'assets', id, 'manifest'] as const,
  systems: ['anatomy', 'systems'] as const,
  regions: ['anatomy', 'regions'] as const,
  structure: (id: string) => ['anatomy', 'structures', id] as const,
  relations: (id: string) => ['anatomy', 'structures', id, 'relations'] as const,
};

export async function fetchAssets(): Promise<AnatomicalAsset[]> {
  const page = await unwrap(
    apiClient.GET('/api/v1/anatomy/assets/', { params: { query: { page_size: 50 } } }),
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

export function useSystems() {
  return useQuery<AnatomicalSystem[]>({
    queryKey: viewerKeys.systems,
    queryFn: () => unwrap(apiClient.GET('/api/v1/anatomy/systems/')),
    staleTime: CONTENT_STALE_MS,
  });
}

export function useRegions() {
  return useQuery<AnatomicalRegion[]>({
    queryKey: viewerKeys.regions,
    queryFn: () => unwrap(apiClient.GET('/api/v1/anatomy/regions/')),
    staleTime: CONTENT_STALE_MS,
  });
}

export function useStructureCard(id: string | null) {
  return useQuery<StructureCard>({
    queryKey: viewerKeys.structure(id ?? ''),
    queryFn: () =>
      unwrap(
        apiClient.GET('/api/v1/anatomy/structures/{id}/', { params: { path: { id: id ?? '' } } }),
      ),
    enabled: id !== null,
    staleTime: CONTENT_STALE_MS,
  });
}

export function useStructureRelations(id: string | null) {
  return useQuery<StructureRelation[]>({
    queryKey: viewerKeys.relations(id ?? ''),
    queryFn: async () => {
      const page = await unwrap(
        apiClient.GET('/api/v1/anatomy/structures/{id}/relations/', {
          params: { path: { id: id ?? '' }, query: { page_size: 100 } },
        }),
      );
      return page.results;
    },
    enabled: id !== null,
    staleTime: CONTENT_STALE_MS,
  });
}
