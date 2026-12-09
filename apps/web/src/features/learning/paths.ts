import type { LearningKind } from '@anatomy-lab/api-client';

import { KIND_SEGMENTS } from './api';

/** Parámetro del visor que abre la guía de cada tipo (/viewer/:id?recorrido=...). */
export const GUIDE_PARAMS: Record<LearningKind, string> = {
  LESSON: 'leccion',
  TOUR: 'recorrido',
  DISSECTION: 'diseccion',
};
/** Paso de la guía en la dirección, empezando en 1. */
export const STEP_PARAM = 'paso';

const KINDS = Object.keys(GUIDE_PARAMS) as LearningKind[];

export const learningPaths = {
  home: '/learning',
  activity: (kind: LearningKind, slug: string) => `/learning/${KIND_SEGMENTS[kind]}/${slug}`,
  progress: '/app/progress',
};

/** Visor con la guía de una actividad; ``step`` empieza en 0. */
export function guidePath(assetId: string, kind: LearningKind, slug: string, step = 0): string {
  const query = new URLSearchParams({ [GUIDE_PARAMS[kind]]: slug });
  if (step > 0) query.set(STEP_PARAM, String(step + 1));
  return `/viewer/${assetId}?${query.toString()}`;
}

export interface GuideRequest {
  kind: LearningKind;
  slug: string;
  /** Paso pedido en la dirección (0 = el primero), o null si no se indicó. */
  step: number | null;
}

/** Guía pedida en la dirección del visor, si la hay. */
export function guideFromSearch(params: URLSearchParams): GuideRequest | null {
  for (const kind of KINDS) {
    const slug = params.get(GUIDE_PARAMS[kind]);
    if (slug) {
      const step = Number.parseInt(params.get(STEP_PARAM) ?? '', 10);
      return { kind, slug, step: Number.isFinite(step) && step >= 1 ? step - 1 : null };
    }
  }
  return null;
}

export function kindFromSegment(segment: string | undefined): LearningKind | null {
  return KINDS.find((kind) => KIND_SEGMENTS[kind] === segment) ?? null;
}
