import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import {
  AppText,
  Button,
  ErrorState,
  ListItem,
  LoadingState,
  Notice,
  Screen,
} from '../../src/components';
import { useDashboard } from '../../src/features/progress/api';
import { localized, type MessageKey, useLocale, useT } from '../../src/i18n';
import { routes } from '../../src/navigation/routes';
import { useSessionStore } from '../../src/stores/session';
import { RADIUS, SPACE, usePalette } from '../../src/theme';

const KINDS = ['LESSON', 'TOUR', 'DISSECTION'] as const;

function Tile({ label, value }: { label: string; value: number }) {
  const palette = usePalette();
  return (
    <View
      style={[styles.tile, { borderColor: palette.border, backgroundColor: palette.surfaceRaised }]}
      accessible
      accessibilityLabel={`${label}: ${value}`}
    >
      <AppText variant="title">{value}</AppText>
      <AppText variant="muted">{label}</AppText>
    </View>
  );
}

/** Progreso académico: estructuras vistas, estudiadas y dominadas, y actividades. */
export default function ProgressScreen() {
  const t = useT();
  const locale = useLocale();
  const router = useRouter();
  const status = useSessionStore((state) => state.status);
  const dashboard = useDashboard();

  if (status === 'anonymous' || status === 'unknown') {
    return (
      <Screen>
        <Notice text={t('progress.loginRequired')} />
        <Button label={t('auth.login')} onPress={() => router.push(routes.login)} />
      </Screen>
    );
  }
  if (status === 'offline') {
    return (
      <Screen>
        <Notice text={t('common.needsConnection')} />
      </Screen>
    );
  }
  if (dashboard.isPending) return <LoadingState />;
  if (dashboard.isError) return <ErrorState onRetry={() => void dashboard.refetch()} />;
  const data = dashboard.data;
  const completed = KINDS.reduce((sum, kind) => sum + data.totals[kind].completed, 0);
  const inProgress = KINDS.reduce((sum, kind) => sum + data.totals[kind].in_progress, 0);
  return (
    <Screen testID="progress-screen">
      <AppText variant="heading">{t('progress.structures')}</AppText>
      <View style={styles.tiles}>
        <Tile label={t('progress.seen')} value={data.structures.seen} />
        <Tile label={t('progress.studied')} value={data.structures.studied} />
        <Tile label={t('progress.mastered')} value={data.structures.mastered} />
      </View>
      <AppText variant="heading">{t('progress.activities')}</AppText>
      <View style={styles.tiles}>
        <Tile label={t('progress.completed')} value={completed} />
        <Tile label={t('progress.inProgress')} value={inProgress} />
      </View>
      {completed + inProgress === 0 && data.structures.seen === 0 ? (
        <Notice text={t('progress.none')} />
      ) : null}
      {data.recommendations.length > 0 ? (
        <View>
          <AppText variant="heading">{t('progress.recommendations')}</AppText>
          {data.recommendations.map((recommendation) => (
            <ListItem
              key={recommendation.item.id}
              title={localized(recommendation.item.title, locale)}
              subtitle={t(`learning.kinds.${recommendation.item.kind}` as MessageKey)}
            />
          ))}
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.md },
  tile: {
    flexGrow: 1,
    minWidth: 96,
    borderWidth: 1,
    borderRadius: RADIUS.lg,
    padding: SPACE.md,
    gap: SPACE.xs,
  },
});
