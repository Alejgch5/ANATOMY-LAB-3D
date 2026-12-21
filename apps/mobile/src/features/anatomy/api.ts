import type { AnatomicalAsset, StructureSummary } from '@anatomy-lab/api-client';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';

import {
  downloadedPacks,
  offlineCard,
  offlineCards,
  offlineCatalogs,
  offlineRelations,
  packsWithStructure,
} from '../../offline/content';
import { withOfflineFallback } from '../../offline/fallback';
import { publicClient, unwrap } from '../../services/http';
import { filterCards, type StructureFilters } from './offlineQueries';

export type { StructureFilters };

export const MIN_QUERY_LENGTH = 2;
export const PAGE_SIZE = 30;

export const anatomyKeys = {
  systems: ['anatomy', 'systems'] as const,
  regions: ['anatomy', 'regions'] as const,
  structures: (filters: StructureFilters) => ['anatomy', 'structures', filters] as const,
  structure: (id: string) => ['anatomy', 'structure', id] as const,
  relations: (id: string) => ['anatomy', 'relations', id] as const,
  structureAssets: (id: string) => ['anatomy', 'structure-assets', id] as const,
  models: ['anatomy', 'models'] as const,
};

export function useSystems() {
  return useQuery({
    queryKey: anatomyKeys.systems,
    queryFn: () =>
      withOfflineFallback(
        () => unwrap(publicClient.GET('/api/v1/anatomy/systems/')),
        async () => (await offlineCatalogs())?.systems ?? null,
      ),
  });
}

export function useRegions() {
  return useQuery({
    queryKey: anatomyKeys.regions,
    queryFn: () =>
      withOfflineFallback(
        () => unwrap(publicClient.GET('/api/v1/anatomy/regions/')),
        async () => (await offlineCatalogs())?.regions ?? null,
      ),
  });
}

interface StructurePage {
  count: number;
  results: StructureSummary[];
  next: number | null;
  offline: boolean;
}

async function offlinePage(filters: StructureFilters, page: number): Promise<StructurePage | null> {
  const catalogs = await offlineCatalogs();
  if (!catalogs) return null;
  const all = filterCards(await offlineCards(), filters, catalogs.regions);
  const start = (page - 1) * PAGE_SIZE;
  return {
    count: all.length,
    results: all.slice(start, start + PAGE_SIZE),
    next: start + PAGE_SIZE < all.length ? page + 1 : null,
    offline: true,
  };
}

export function useStructureList(filters: StructureFilters, enabled = true) {
  return useInfiniteQuery({
    queryKey: anatomyKeys.structures(filters),
    initialPageParam: 1,
    enabled,
    queryFn: ({ pageParam }) =>
      withOfflineFallback<StructurePage>(
        async () => {
          const data = await unwrap(
            publicClient.GET('/api/v1/anatomy/structures/', {
              params: { query: { ...filters, page: pageParam, page_size: PAGE_SIZE } },
            }),
          );
          return {
            count: data.count,
            results: data.results,
            next: data.next ? pageParam + 1 : null,
            offline: false,
          };
        },
        () => offlinePage(filters, pageParam),
      ),
    getNextPageParam: (last) => last.next ?? undefined,
  });
}

export function useStructureCard(id: string) {
  return useQuery({
    queryKey: anatomyKeys.structure(id),
    queryFn: () =>
      withOfflineFallback(
        () =>
          unwrap(
            publicClient.GET('/api/v1/anatomy/structures/{id}/', { params: { path: { id } } }),
          ),
        () => offlineCard(id),
      ),
  });
}

export function useStructureRelations(id: string) {
  return useQuery({
    queryKey: anatomyKeys.relations(id),
    queryFn: () =>
      withOfflineFallback(
        async () =>
          (
            await unwrap(
              publicClient.GET('/api/v1/anatomy/structures/{id}/relations/', {
                params: { path: { id }, query: { page_size: 100 } },
              }),
            )
          ).results,
        () => offlineRelations(id),
      ),
  });
}

/** Modelos 3D en los que aparece la estructura (con conexión) o descargados que la tienen. */
export function useStructureModels(id: string) {
  return useQuery({
    queryKey: anatomyKeys.structureAssets(id),
    queryFn: () =>
      withOfflineFallback(
        async () =>
          (
            await unwrap(
              publicClient.GET('/api/v1/anatomy/structures/{id}/assets/', {
                params: { path: { id } },
              }),
            )
          ).map((item) => ({ id: item.asset.id, title: item.asset.title })),
        async () =>
          (await packsWithStructure(id)).map((pack) => ({ id: pack.assetId, title: pack.title })),
      ),
  });
}

/** Modelos 3D aprobados (con conexión) o los descargados (sin ella). */
export function useModels() {
  return useQuery({
    queryKey: anatomyKeys.models,
    queryFn: () =>
      withOfflineFallback<AnatomicalAsset[]>(
        async () =>
          (
            await unwrap(
              publicClient.GET('/api/v1/anatomy/assets/', {
                params: { query: { type: 'MODEL_3D', page_size: 100 } },
              }),
            )
          ).results,
        () => Promise.resolve(offlineModels()),
      ),
  });
}

function offlineModels(): AnatomicalAsset[] | null {
  const packs = downloadedPacks();
  if (packs.length === 0) return null;
  return packs.map((pack) => ({
    id: pack.assetId,
    title: pack.title,
    type: 'MODEL_3D',
    alt_text: { es: '', en: '' },
    caption: { es: '', en: '' },
    region: null,
    layer: null,
    version: pack.assetVersion,
    files: [],
    provenance: {
      code: pack.provenance.code,
      license: pack.provenance.license,
      license_url: pack.provenance.licenseUrl ?? '',
      attribution: pack.provenance.attribution,
    },
    is_fictitious: pack.isFictitious,
  }));
}
