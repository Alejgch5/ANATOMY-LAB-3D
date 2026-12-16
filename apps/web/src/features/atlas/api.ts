/**
 * Datos del atlas anatómico (lectura pública, ADR 0016) compartidos por las páginas del
 * atlas, el buscador y el visor 3D. Solo se sirve contenido publicado.
 */
import type {
  AnatomicalAsset,
  AnatomicalRegion,
  AnatomicalSystem,
  ContentReport,
  ContentReportRequest,
  StructureAsset,
  StructureCard,
  StructureRelation,
  StructureSummary,
  StructureType,
} from '@anatomy-lab/api-client';
import { keepPreviousData, useInfiniteQuery, useMutation, useQuery } from '@tanstack/react-query';

import { apiClient } from '../../services/apiClient';
import { unwrap } from '../../services/http';

/** El contenido publicado cambia poco: se reutiliza durante cinco minutos. */
export const CONTENT_STALE_MS = 5 * 60_000;

/** Resultados por página de los listados del atlas. */
export const PAGE_SIZE = 20;

/** Sugerencias del buscador global y longitud mínima de la consulta. */
export const SUGGESTIONS = 8;
export const MIN_QUERY_LENGTH = 2;

export interface StructureFilters {
  search?: string;
  system?: string;
  region?: string;
  type?: StructureType;
}

export const atlasKeys = {
  systems: ['anatomy', 'systems'] as const,
  regions: ['anatomy', 'regions'] as const,
  structures: (filters: StructureFilters) => ['anatomy', 'structures', 'list', filters] as const,
  suggestions: (query: string) => ['anatomy', 'structures', 'suggestions', query] as const,
  structure: (id: string) => ['anatomy', 'structures', id] as const,
  relations: (id: string) => ['anatomy', 'structures', id, 'relations'] as const,
  structureAssets: (id: string) => ['anatomy', 'structures', id, 'assets'] as const,
  regionAssets: (code: string) => ['anatomy', 'assets', 'region', code] as const,
};

export function useSystems() {
  return useQuery<AnatomicalSystem[]>({
    queryKey: atlasKeys.systems,
    queryFn: () => unwrap(apiClient.GET('/api/v1/anatomy/systems/')),
    staleTime: CONTENT_STALE_MS,
  });
}

export function useRegions() {
  return useQuery<AnatomicalRegion[]>({
    queryKey: atlasKeys.regions,
    queryFn: () => unwrap(apiClient.GET('/api/v1/anatomy/regions/')),
    staleTime: CONTENT_STALE_MS,
  });
}

function structurePage(filters: StructureFilters, page: number, pageSize: number) {
  const { type, ...rest } = filters;
  return unwrap(
    apiClient.GET('/api/v1/anatomy/structures/', {
      params: {
        query: { ...rest, ...(type ? { type: [type] } : {}), page, page_size: pageSize },
      },
    }),
  );
}

/** Listado paginado («Cargar más») de estructuras publicadas con filtros. */
export function useStructureList(filters: StructureFilters, enabled = true) {
  return useInfiniteQuery({
    queryKey: atlasKeys.structures(filters),
    queryFn: ({ pageParam }) => structurePage(filters, pageParam, PAGE_SIZE),
    initialPageParam: 1,
    getNextPageParam: (last, pages) => (last.next ? pages.length + 1 : undefined),
    enabled,
    staleTime: CONTENT_STALE_MS,
  });
}

/** Sugerencias del buscador: primeras coincidencias (nombres, sinónimos, latín y código). */
export function useStructureSuggestions(query: string) {
  const search = query.trim();
  return useQuery({
    queryKey: atlasKeys.suggestions(search),
    queryFn: async () => {
      const page = await structurePage({ search }, 1, SUGGESTIONS);
      return { results: page.results satisfies StructureSummary[], count: page.count };
    },
    enabled: search.length >= MIN_QUERY_LENGTH,
    placeholderData: keepPreviousData,
    staleTime: CONTENT_STALE_MS,
  });
}

export function useStructureCard(id: string | null) {
  return useQuery<StructureCard>({
    queryKey: atlasKeys.structure(id ?? ''),
    queryFn: () =>
      unwrap(
        apiClient.GET('/api/v1/anatomy/structures/{id}/', { params: { path: { id: id ?? '' } } }),
      ),
    enabled: id !== null,
    staleTime: CONTENT_STALE_MS,
  });
}

/** Todas las relaciones publicadas de una estructura (hasta 100, el máximo por página). */
export function useStructureRelations(id: string | null) {
  return useQuery<StructureRelation[]>({
    queryKey: atlasKeys.relations(id ?? ''),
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

/** Modelos 3D aprobados en los que aparece una estructura (para «Ver en el modelo 3D»). */
export function useStructureAssets(id: string) {
  return useQuery<StructureAsset[]>({
    queryKey: atlasKeys.structureAssets(id),
    queryFn: () =>
      unwrap(
        apiClient.GET('/api/v1/anatomy/structures/{id}/assets/', { params: { path: { id } } }),
      ),
    staleTime: CONTENT_STALE_MS,
  });
}

/** Modelos 3D de una región y de sus subregiones. */
export function useRegionAssets(code: string) {
  return useQuery<AnatomicalAsset[]>({
    queryKey: atlasKeys.regionAssets(code),
    queryFn: async () => {
      const page = await unwrap(
        apiClient.GET('/api/v1/anatomy/assets/', {
          params: { query: { region: code, type: 'MODEL_3D', page_size: 50 } },
        }),
      );
      return page.results;
    },
    staleTime: CONTENT_STALE_MS,
  });
}

/** Aviso de un error en el contenido publicado (requiere sesión). */
export function useReportContent() {
  return useMutation<ContentReport, Error, ContentReportRequest>({
    mutationFn: (body) => unwrap(apiClient.POST('/api/v1/anatomy/reports/', { body })),
  });
}
