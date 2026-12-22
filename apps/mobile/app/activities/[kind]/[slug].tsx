import type { LearningItemDetail } from '@anatomy-lab/api-client';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  AppText,
  Badge,
  ErrorState,
  ListItem,
  LoadingState,
  Notice,
  Screen,
} from '../../../src/components';
import { trace } from '../../../src/diagnostics';
import { ActivityPlayer } from '../../../src/features/learning/ActivityPlayer';
import {
  type GuideKind,
  isGuideKind,
  useActivityProgress,
  useLearningItem,
} from '../../../src/features/learning/api';
import { localized, useLocale, useT } from '../../../src/i18n';
import { routes } from '../../../src/navigation/routes';
import { OfflineUnavailableError } from '../../../src/offline/fallback';
import { pendingActivityProgress } from '../../../src/offline/syncQueue';
import { useSessionStore } from '../../../src/stores/session';
import { SPACE } from '../../../src/theme';

/**
 * Actividad del plan Plus vista sin el plan (ADR 0048): el servidor solo envía la muestra. Se
 * informa sin vender nada dentro de la app (ADR 0049); las fichas siguen siendo gratuitas.
 */
function LockedActivity({ item }: { item: LearningItemDetail }) {
  const t = useT();
  const locale = useLocale();
  const router = useRouter();
  return (
    <Screen testID="locked-activity">
      <View style={styles.badges}>
        <Badge label={t('learning.plusBadge')} />
        {item.is_fictitious ? <Badge label={t('common.fictitiousBadge')} tone="warning" /> : null}
      </View>
      <AppText variant="title">{localized(item.title, locale)}</AppText>
      <AppText variant="muted">{localized(item.summary, locale)}</AppText>
      <Notice tone="info" text={t('learning.plusLocked')} testID="plus-locked" />
      {item.structures.length > 0 ? (
        <AppText variant="heading">{t('learning.keyStructures')}</AppText>
      ) : null}
      {item.structures.map((structure) => (
        <ListItem
          key={structure.id}
          title={localized(structure.name, locale)}
          onPress={() => router.push(routes.structure(structure.id))}
        />
      ))}
    </Screen>
  );
}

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

  const playerKey = `${kind}:${slug}:${item.data?.version ?? ''}`;
  useEffect(() => {
    trace(`actividad: reproductor ${playerKey}`);
  }, [playerKey]);

  // Con sesión y conexión se espera al progreso guardado para empezar en su paso. Solo en la
  // primera carga: después, una recarga en segundo plano (el progreso se vuelve a pedir tras
  // cada sincronización) o un fallo con los datos ya cargados no desmontan la actividad.
  const loaded = item.data !== undefined && !(status === 'authenticated' && progress.isPending);
  const [started, setStarted] = useState(loaded);
  if (loaded && !started) setStarted(true);

  const data = item.data;
  if (data === undefined) {
    if (item.isError) {
      trace(`actividad sin datos: ${String(item.error)}`);
      return item.error instanceof OfflineUnavailableError ? (
        <View style={styles.padded}>
          <Notice tone="warning" text={t('common.offlineUnavailable')} />
        </View>
      ) : (
        <ErrorState onRetry={() => void item.refetch()} />
      );
    }
    trace('actividad: cargando el contenido');
    return <LoadingState />;
  }
  if (data.locked) return <LockedActivity item={data} />;
  if (!loaded) {
    trace(`actividad: progreso ${progress.status}/${progress.fetchStatus}`);
    if (!started) return <LoadingState />;
  }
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
      key={playerKey}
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
  badges: { flexDirection: 'row', gap: SPACE.xs },
});
