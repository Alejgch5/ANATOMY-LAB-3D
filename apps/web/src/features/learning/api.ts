import type {
  ActivityProgress,
  LearningItemDetail,
  LearningItemSummary,
  LearningKind,
  LearningLevel,
  ProgressDashboard,
  StructureProgress,
} from '@anatomy-lab/api-client';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { apiClient } from '../../services/apiClient';
import { unwrap } from '../../services/http';
import { useSession } from '../authentication/hooks';
import { CONTENT_STALE_MS } from '../atlas/api';

/** Segmento de la API y de la web de cada tipo de actividad. */
export const KIND_SEGMENTS: Record<LearningKind, 'lessons' | 'tours' | 'dissections' | 'cases'> = {
  LESSON: 'lessons',
  TOUR: 'tours',
  DISSECTION: 'dissections',
  CASE: 'cases',
};

export interface LearningFilters {
  kind?: LearningKind;
  level?: LearningLevel;
  region?: string;
  structure?: string;
  search?: string;
}

export const learningKeys = {
  items: (filters: LearningFilters) => ['learning', 'items', filters] as const,
  item: (kind: LearningKind, slug: string) => ['learning', kind, slug] as const,
};

export const progressKeys = {
  all: ['progress'] as const,
  dashboard: ['progress', 'dashboard'] as const,
  history: ['progress', 'history'] as const,
  structures: (level?: string) => ['progress', 'structures', level ?? 'ALL'] as const,
  activity: (kind: LearningKind, slug: string) => ['progress', 'activity', kind, slug] as const,
};

/** Actividades publicadas (hasta 100: el catálogo de la fase es pequeño). */
export function useLearningItems(filters: LearningFilters = {}) {
  return useQuery<LearningItemSummary[]>({
    queryKey: learningKeys.items(filters),
    queryFn: async () => {
      const page = await unwrap(
        apiClient.GET('/api/v1/learning/items/', {
          params: {
            query: {
              kind: filters.kind ? [filters.kind] : undefined,
              level: filters.level ? [filters.level] : undefined,
              region: filters.region || undefined,
              structure: filters.structure || undefined,
              search: filters.search || undefined,
              page_size: 100,
            },
          },
        }),
      );
      return page.results;
    },
    placeholderData: keepPreviousData,
    staleTime: CONTENT_STALE_MS,
  });
}

// Las tres rutas de cada recurso comparten exactamente el mismo contrato: se construyen a
// partir del tipo y se tipan como la de las lecciones.
type ItemPath = '/api/v1/learning/lessons/{slug}/';
type ProgressPath = '/api/v1/progress/activities/lessons/{slug}/';
type CompletePath = '/api/v1/progress/activities/lessons/{slug}/complete/';

const itemPath = (kind: LearningKind) =>
  `/api/v1/learning/${KIND_SEGMENTS[kind]}/{slug}/` as ItemPath;
const progressPath = (kind: LearningKind) =>
  `/api/v1/progress/activities/${KIND_SEGMENTS[kind]}/{slug}/` as ProgressPath;
const completePath = (kind: LearningKind) =>
  `/api/v1/progress/activities/${KIND_SEGMENTS[kind]}/{slug}/complete/` as CompletePath;

export function useLearningItem(kind: LearningKind | null, slug: string) {
  return useQuery<LearningItemDetail>({
    queryKey: learningKeys.item(kind ?? 'LESSON', slug),
    queryFn: () =>
      unwrap(apiClient.GET(itemPath(kind ?? 'LESSON'), { params: { path: { slug } } })),
    enabled: kind !== null && slug !== '',
    staleTime: CONTENT_STALE_MS,
  });
}

// --- Progreso (solo con sesión) -----------------------------------------------------------

export function useProgressDashboard() {
  const { isAuthenticated } = useSession();
  return useQuery<ProgressDashboard>({
    queryKey: progressKeys.dashboard,
    queryFn: () => unwrap(apiClient.GET('/api/v1/progress/dashboard/')),
    enabled: isAuthenticated,
  });
}

/** Historial del usuario (hasta 100 actividades), para marcar el catálogo. */
export function useProgressHistory() {
  const { isAuthenticated } = useSession();
  return useQuery<ActivityProgress[]>({
    queryKey: progressKeys.history,
    queryFn: async () => {
      const page = await unwrap(
        apiClient.GET('/api/v1/progress/activities/', { params: { query: { page_size: 100 } } }),
      );
      return page.results;
    },
    enabled: isAuthenticated,
  });
}

export function useStructureProgress(level?: 'SEEN' | 'STUDIED') {
  const { isAuthenticated } = useSession();
  return useQuery<StructureProgress[]>({
    queryKey: progressKeys.structures(level),
    queryFn: async () => {
      const page = await unwrap(
        apiClient.GET('/api/v1/progress/structures/', {
          params: { query: { level, page_size: 100 } },
        }),
      );
      return page.results;
    },
    enabled: isAuthenticated,
  });
}

export function useActivityProgress(kind: LearningKind | null, slug: string) {
  const { isAuthenticated } = useSession();
  return useQuery<ActivityProgress>({
    queryKey: progressKeys.activity(kind ?? 'LESSON', slug),
    queryFn: () =>
      unwrap(apiClient.GET(progressPath(kind ?? 'LESSON'), { params: { path: { slug } } })),
    // Un caso clínico no tiene pasos que seguir: su resultado está en el laboratorio.
    enabled: isAuthenticated && kind !== null && kind !== 'CASE' && slug !== '',
  });
}

/** Registrar un paso, completar o volver a empezar; actualiza todo el progreso en caché. */
export function useProgressActions(kind: LearningKind, slug: string) {
  const queryClient = useQueryClient();
  const onSuccess = (progress: ActivityProgress) => {
    queryClient.setQueryData(progressKeys.activity(kind, slug), progress);
    void queryClient.invalidateQueries({
      queryKey: progressKeys.all,
      predicate: (query) => query.queryKey[1] !== 'activity',
    });
  };
  const options = { path: { slug } };
  return {
    recordStep: useMutation({
      mutationFn: (position: number) =>
        unwrap(apiClient.PUT(progressPath(kind), { params: options, body: { position } })),
      onSuccess,
    }),
    complete: useMutation({
      mutationFn: () => unwrap(apiClient.POST(completePath(kind), { params: options })),
      onSuccess,
    }),
    restart: useMutation({
      mutationFn: () => unwrap(apiClient.DELETE(progressPath(kind), { params: options })),
      onSuccess,
    }),
  };
}
