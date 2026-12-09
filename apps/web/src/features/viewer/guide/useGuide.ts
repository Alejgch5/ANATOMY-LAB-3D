import type { LearningItemDetail } from '@anatomy-lab/api-client';
import { type AnatomyViewer, sanitizeScene } from '@anatomy-lab/viewer-core';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';

import { useSession } from '../../authentication/hooks';
import { useActivityProgress, useLearningItem, useProgressActions } from '../../learning/api';
import { type GuideRequest, STEP_PARAM } from '../../learning/paths';

export interface Guide {
  request: GuideRequest;
  item: LearningItemDetail | undefined;
  isPending: boolean;
  error: unknown;
  /** El modelo abierto no es el de la actividad. */
  otherModel: boolean;
  step: number;
  total: number;
  /** Estructuras del paso que no están en el modelo. */
  missing: string[];
  completed: boolean;
  completing: boolean;
  canSave: boolean;
  goTo: (step: number) => void;
  reapply: () => void;
  complete: () => void;
}

/**
 * Estado de la guía de una actividad en el visor (ADR 0030). Vive en el espacio de trabajo
 * del visor, no en su pestaña, para que el paso no se pierda al cambiar de pestaña.
 *
 * - Paso inicial: el de la dirección (?paso=), o el guardado si la actividad está en curso.
 * - Cada paso aplica su escena (cuando el modelo ya está cargado), se refleja en la
 *   dirección y, con sesión, se guarda en el progreso.
 */
export function useGuide(
  viewer: AnatomyViewer,
  assetId: string,
  modelReady: boolean,
  request: GuideRequest | null,
): Guide | null {
  const { status, isAuthenticated } = useSession();
  const kind = request?.kind ?? null;
  const slug = request?.slug ?? '';
  const key = request ? `${request.kind}:${request.slug}` : '';
  const item = useLearningItem(kind, slug);
  const progress = useActivityProgress(kind, slug);
  const { recordStep, complete } = useProgressActions(kind ?? 'LESSON', slug);
  const saveStep = recordStep.mutate;
  const [, setSearchParams] = useSearchParams();
  // El paso elegido pertenece a una actividad: si cambia la actividad, vuelve al pedido.
  const [selection, setSelection] = useState<{ key: string; step: number | null }>({
    key,
    step: request?.step ?? null,
  });
  const [missing, setMissing] = useState<string[]>([]);
  const applied = useRef<string | null>(null);
  const recorded = useRef<string | null>(null);

  const data = item.data;
  const total = data?.steps.length ?? 0;
  const chosen = selection.key === key ? selection.step : (request?.step ?? null);
  // Hasta saber si hay sesión no se sabe en qué paso empezar (el guardado o el primero).
  const progressKnown = status !== 'unknown' && (!isAuthenticated || progress.isFetched);
  const saved = progress.data?.status === 'IN_PROGRESS' ? progress.data.position : 0;
  const step = Math.min(Math.max(chosen ?? saved, 0), Math.max(total - 1, 0));
  const otherModel = Boolean(data && data.asset?.id !== assetId);
  const ready =
    request !== null &&
    modelReady &&
    data !== undefined &&
    !otherModel &&
    progressKnown &&
    total > 0;

  const apply = useCallback(
    (index: number) => {
      const scene = sanitizeScene(data?.steps[index]?.scene) ?? {};
      void viewer.applyScene(scene).then(setMissing);
    },
    [data, viewer],
  );

  // La escena y la dirección cambian una vez por paso.
  useEffect(() => {
    const appliedKey = `${key}#${step}`;
    if (!ready || applied.current === appliedKey) return;
    applied.current = appliedKey;
    apply(step);
    setSearchParams(
      (params) => {
        params.set(STEP_PARAM, String(step + 1));
        return params;
      },
      { replace: true },
    );
  }, [apply, key, ready, setSearchParams, step]);

  // Con sesión, cada paso mostrado se guarda en el progreso (también si la sesión se abre
  // con la guía ya en marcha).
  useEffect(() => {
    const recordKey = `${key}#${step}`;
    if (!ready || !isAuthenticated || recorded.current === recordKey) return;
    recorded.current = recordKey;
    saveStep(step);
  }, [isAuthenticated, key, ready, saveStep, step]);

  if (!request) return null;
  return {
    request,
    item: data,
    isPending: item.isPending || !progressKnown,
    error: item.error,
    otherModel,
    step,
    total,
    missing,
    completed: progress.data?.status === 'COMPLETED',
    completing: complete.isPending,
    canSave: isAuthenticated,
    goTo: (index) =>
      setSelection({ key, step: Math.min(Math.max(index, 0), Math.max(total - 1, 0)) }),
    reapply: () => apply(step),
    complete: () => complete.mutate(),
  };
}
