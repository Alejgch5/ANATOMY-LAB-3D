import type { LearningItemSummary, LearningKind } from '@anatomy-lab/api-client';
import { useQuery } from '@tanstack/react-query';

import { offlineActivities } from '../../offline/content';
import { withOfflineFallback } from '../../offline/fallback';
import { apiClient } from '../../services/apiClient';
import { unwrap } from '../../services/http';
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

const ANONYMOUS = 'anonymous';

/**
 * Las actividades Plus llegan como muestra a quien no tiene el plan (ADR 0048): la respuesta
 * depende de quién mira. Se piden con el token, si hay sesión, cuando ya se sabe quién es, y
 * se guardan por persona para no mezclar la muestra con la actividad completa.
 */
export const learningKeys = {
  guides: (viewer = ANONYMOUS) => ['learning', 'guides', viewer] as const,
  cases: (viewer = ANONYMOUS) => ['learning', 'cases', viewer] as const,
  item: (kind: GuideKind, slug: string, viewer = ANONYMOUS) =>
    ['learning', kind, slug, viewer] as const,
  progress: (kind: GuideKind, slug: string) => ['progress', 'activity', kind, slug] as const,
};

function useViewer() {
  const status = useSessionStore((state) => state.status);
  const userId = useSessionStore((state) => state.user?.id ?? null);
  return { ready: status !== 'unknown', viewer: userId ?? ANONYMOUS };
}

// Las tres rutas de cada recurso comparten el contrato: se tipan como las de las lecciones.
type ItemPath = '/api/v1/learning/lessons/{slug}/';
type ProgressPath = '/api/v1/progress/activities/lessons/{slug}/';
const itemPath = (kind: GuideKind) => `/api/v1/learning/${SEGMENTS[kind]}/{slug}/` as ItemPath;
const progressPath = (kind: GuideKind) =>
  `/api/v1/progress/activities/${SEGMENTS[kind]}/{slug}/` as ProgressPath;

async function publishedItems(kinds: LearningKind[]): Promise<LearningItemSummary[]> {
  const page = await unwrap(
    apiClient.GET('/api/v1/learning/items/', {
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
  const { ready, viewer } = useViewer();
  return useQuery({
    queryKey: learningKeys.guides(viewer),
    enabled: ready,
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
  const { ready, viewer } = useViewer();
  return useQuery({
    queryKey: learningKeys.cases(viewer),
    queryFn: () => publishedItems(['CASE']),
    enabled: enabled && ready,
  });
}

/** Detalle de una actividad con sus pasos; sin conexión, el del paquete descargado. */
export function useLearningItem(kind: GuideKind, slug: string) {
  const { ready, viewer } = useViewer();
  return useQuery({
    queryKey: learningKeys.item(kind, slug, viewer),
    enabled: ready,
    queryFn: () =>
      withOfflineFallback(
        () => unwrap(apiClient.GET(itemPath(kind), { params: { path: { slug } } })),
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
