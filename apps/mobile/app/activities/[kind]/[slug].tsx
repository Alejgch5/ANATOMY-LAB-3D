import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';

import { ErrorState, LoadingState, Notice } from '../../../src/components';
import { trace } from '../../../src/diagnostics';
import { ActivityPlayer } from '../../../src/features/learning/ActivityPlayer';
import {
  type GuideKind,
  isGuideKind,
  useActivityProgress,
  useLearningItem,
} from '../../../src/features/learning/api';
import { useT } from '../../../src/i18n';
import { OfflineUnavailableError } from '../../../src/offline/fallback';
import { pendingActivityProgress } from '../../../src/offline/syncQueue';
import { useSessionStore } from '../../../src/stores/session';
import { SPACE } from '../../../src/theme';

function Activity({ kind, slug, step }: { kind: GuideKind; slug: string; step?: string }) {
  const t = useT();
  const router = useRouter();
  const item = useLearningItem(kind, slug);
  const progress = useActivityProgress(kind, slug);
  const status = useSessionStore((state) => state.status);
  const userId = useSessionStore((state) => state.user?.id ?? null);
  useEffect(() => {
    trace(`actividad ${kind}/${slug} montada (paso de la dirección: ${step ?? 'ninguno'})`);
    // Solo al montarse: es la traza de cuántas veces se monta la pantalla.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Con sesión y conexión se espera al progreso guardado para empezar en su paso.
  if (item.isPending || (status === 'authenticated' && progress.isPending)) {
    return <LoadingState />;
  }
  if (item.isError) {
    return item.error instanceof OfflineUnavailableError ? (
      <View style={styles.padded}>
        <Notice tone="warning" text={t('common.offlineUnavailable')} />
      </View>
    ) : (
      <ErrorState onRetry={() => void item.refetch()} />
    );
  }
  const data = item.data;
  // Lo que aún no se ha enviado es más reciente que lo guardado en el servidor.
  const local = userId ? pendingActivityProgress(userId, kind, slug, data.version) : null;
  const saved = progress.data;
  // El paso de la dirección manda (si la pantalla se vuelve a montar, sigue en él); si no, lo
  // pendiente de enviar, que es más reciente que lo guardado en el servidor.
  const requested = step === undefined ? Number.NaN : Number.parseInt(step, 10);
  const initialStep = Number.isFinite(requested)
    ? requested
    : (local?.position ?? (saved?.status === 'IN_PROGRESS' ? saved.position : 0));
  const completedBefore = saved?.status === 'COMPLETED' || (local?.completed ?? false);
  return (
    <ActivityPlayer
      key={`${kind}:${slug}:${data.version}`}
      item={data}
      initialStep={initialStep}
      completedBefore={completedBefore}
      onStepChange={(index) => router.setParams({ step: String(index) })}
    />
  );
}

/** Lección, recorrido o disección guiada; funciona sin conexión si está descargada. */
export default function ActivityScreen() {
  const t = useT();
  const { kind, slug, step } = useLocalSearchParams<{
    kind: string;
    slug: string;
    step?: string;
  }>();
  if (!isGuideKind(kind) || !slug) return <ErrorState message={t('common.error')} />;
  return <Activity kind={kind} slug={slug} step={step} />;
}

const styles = StyleSheet.create({
  padded: { padding: SPACE.lg },
});
