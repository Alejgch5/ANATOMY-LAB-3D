import { useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { ErrorState, LoadingState, Notice } from '../../../src/components';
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

function Activity({ kind, slug }: { kind: GuideKind; slug: string }) {
  const t = useT();
  const item = useLearningItem(kind, slug);
  const progress = useActivityProgress(kind, slug);
  const status = useSessionStore((state) => state.status);
  const userId = useSessionStore((state) => state.user?.id ?? null);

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
  const initialStep =
    local?.position ?? (saved?.status === 'IN_PROGRESS' ? saved.position : 0);
  const completedBefore = saved?.status === 'COMPLETED' || (local?.completed ?? false);
  return (
    <ActivityPlayer
      key={`${kind}:${slug}:${data.version}`}
      item={data}
      initialStep={initialStep}
      completedBefore={completedBefore}
    />
  );
}

/** Lección, recorrido o disección guiada; funciona sin conexión si está descargada. */
export default function ActivityScreen() {
  const t = useT();
  const { kind, slug } = useLocalSearchParams<{ kind: string; slug: string }>();
  if (!isGuideKind(kind) || !slug) return <ErrorState message={t('common.error')} />;
  return <Activity kind={kind} slug={slug} />;
}

const styles = StyleSheet.create({
  padded: { padding: SPACE.lg },
});
