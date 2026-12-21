import type { LearningItemSummary, LearningKind } from '@anatomy-lab/api-client';
import { useQuery } from '@tanstack/react-query';

import { offlineActivities } from '../../offline/content';
import { withOfflineFallback } from '../../offline/fallback';
import { apiClient } from '../../services/apiClient';
import { publicClient, unwrap } from '../../services/http';
import { useSessionStore } from '../../stores/session';

/** Tipos con pasos guiados en el visor (un caso clínico se resuelve en las evaluaciones). */
export type GuideKind = Exclude<LearningKind, 'CASE'>;
export const GUIDE_KINDS: readonly GuideKind[] = ['LESSON', 'TOUR', 'DISSECTION'];

const SEGMENTS = {
  LESSON: 'lessons',
  TOUR: 'tours',
  DISSECTION: 'dissections',
} as const satisfies Record<GuideKind, string>;

export function isGuideKind(value: string | undefined): value is GuideKind {
  return GUIDE_KINDS.includes(value as GuideKind);
}

export const learningKeys = {
  guides: ['learning', 'guides'] as const,
  cases: ['learning', 'cases'] as const,
  item: (kind: GuideKind, slug: string) => ['learning', kind, slug] as const,
  progress: (kind: GuideKind, slug: string) => ['progress', 'activity', kind, slug] as const,
};

// Las tres rutas de cada recurso comparten el contrato: se tipan como las de las lecciones.
type ItemPath = '/api/v1/learning/lessons/{slug}/';
type ProgressPath = '/api/v1/progress/activities/lessons/{slug}/';
const itemPath = (kind: GuideKind) => `/api/v1/learning/${SEGMENTS[kind]}/{slug}/` as ItemPath;
const progressPath = (kind: GuideKind) =>
  `/api/v1/progress/activities/${SEGMENTS[kind]}/{slug}/` as ProgressPath;

async function publishedItems(kinds: LearningKind[]): Promise<LearningItemSummary[]> {
  const page = await unwrap(
    publicClient.GET('/api/v1/learning/items/', {
      params: { query: { kind: kinds, page_size: 100 } },
    }),
  );
  return page.results;
}

export interface GuideList {
  items: LearningItemSummary[];
  /** Sin conexión: solo las actividades de los paquetes descargados. */
  offline: boolean;
}

/** Lecciones, recorridos y disecciones publicados; sin conexión, los de las descargas. */
export function useGuideActivities() {
  return useQuery({
    queryKey: learningKeys.guides,
    queryFn: () =>
      withOfflineFallback<GuideList>(
        async () => ({ items: await publishedItems([...GUIDE_KINDS]), offline: false }),
        async () => {
          const items = await offlineActivities();
          return items.length > 0 ? { items, offline: true } : null;
        },
      ),
  });
}

/** Casos clínicos publicados (necesitan conexión: los corrige el servidor). */
export function useClinicalCases(enabled: boolean) {
  return useQuery({
    queryKey: learningKeys.cases,
    queryFn: () => publishedItems(['CASE']),
    enabled,
  });
}

/** Detalle de una actividad con sus pasos; sin conexión, el del paquete descargado. */
export function useLearningItem(kind: GuideKind, slug: string) {
  return useQuery({
    queryKey: learningKeys.item(kind, slug),
    queryFn: () =>
      withOfflineFallback(
        () => unwrap(publicClient.GET(itemPath(kind), { params: { path: { slug } } })),
        async () =>
          (await offlineActivities()).find((item) => item.kind === kind && item.slug === slug) ??
          null,
      ),
  });
}

/** Progreso guardado en el servidor (solo con sesión y conexión). */
export function useActivityProgress(kind: GuideKind, slug: string) {
  const authenticated = useSessionStore((state) => state.status === 'authenticated');
  return useQuery({
    queryKey: learningKeys.progress(kind, slug),
    queryFn: () => unwrap(apiClient.GET(progressPath(kind), { params: { path: { slug } } })),
    enabled: authenticated,
    retry: false,
  });
}
