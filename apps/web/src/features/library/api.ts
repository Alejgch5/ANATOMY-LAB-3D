import type {
  AnatomicalAsset,
  CitedSource,
  CitedSourceDetail,
  GlossaryLetter,
  GlossaryTerm,
} from '@anatomy-lab/api-client';
import { keepPreviousData, useQuery } from '@tanstack/react-query';

import { apiClient } from '../../services/apiClient';
import { unwrap } from '../../services/http';
import { CONTENT_STALE_MS } from '../atlas/api';

export type GlossaryLanguage = 'es' | 'en' | 'la';

export interface GlossaryQuery {
  letter?: string;
  language?: GlossaryLanguage;
  search?: string;
}

export function useGlossary(query: GlossaryQuery) {
  return useQuery<{ count: number; results: GlossaryTerm[] }>({
    queryKey: ['library', 'terms', query],
    queryFn: async () => {
      const page = await unwrap(
        apiClient.GET('/api/v1/anatomy/terms/', {
          params: {
            query: {
              letter: query.letter || undefined,
              language: query.language,
              search: query.search || undefined,
              page_size: 100,
            },
          },
        }),
      );
      return { count: page.count, results: page.results };
    },
    placeholderData: keepPreviousData,
    staleTime: CONTENT_STALE_MS,
  });
}

export function useGlossaryIndex(language?: GlossaryLanguage) {
  return useQuery<GlossaryLetter[]>({
    queryKey: ['library', 'terms-index', language ?? 'all'],
    queryFn: () =>
      unwrap(apiClient.GET('/api/v1/anatomy/terms/index/', { params: { query: { language } } })),
    staleTime: CONTENT_STALE_MS,
  });
}

/** Imágenes aprobadas; con ``structure``, las que la representan. */
export function useImages(structure?: string) {
  return useQuery<AnatomicalAsset[]>({
    queryKey: ['library', 'images', structure ?? 'all'],
    queryFn: async () => {
      const page = await unwrap(
        apiClient.GET('/api/v1/anatomy/assets/', {
          params: { query: { type: 'IMAGE', structure, page_size: 50 } },
        }),
      );
      return page.results;
    },
    staleTime: CONTENT_STALE_MS,
  });
}

export function useCitedSources(search: string) {
  return useQuery<CitedSource[]>({
    queryKey: ['library', 'sources', search],
    queryFn: async () => {
      const page = await unwrap(
        apiClient.GET('/api/v1/references/sources/', {
          params: { query: { search: search || undefined, page_size: 100 } },
        }),
      );
      return page.results;
    },
    placeholderData: keepPreviousData,
    staleTime: CONTENT_STALE_MS,
  });
}

export function useCitedSource(id: string | null) {
  return useQuery<CitedSourceDetail>({
    queryKey: ['library', 'source', id],
    queryFn: () =>
      unwrap(
        apiClient.GET('/api/v1/references/sources/{id}/', { params: { path: { id: id ?? '' } } }),
      ),
    enabled: id !== null,
    staleTime: CONTENT_STALE_MS,
  });
}
