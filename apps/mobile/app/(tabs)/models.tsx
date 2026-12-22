import type { AnatomicalAsset } from '@anatomy-lab/api-client';
import { useRouter } from 'expo-router';
import { FlatList, StyleSheet, View } from 'react-native';

import {
  AppText,
  Badge,
  EmptyState,
  ErrorState,
  ListItem,
  LoadingState,
  Notice,
} from '../../src/components';
import { useModels } from '../../src/features/anatomy/api';
import { useT } from '../../src/i18n';
import { routes } from '../../src/navigation/routes';
import { useDownloadsStore } from '../../src/features/downloads/manager';
import { downloadedPacks } from '../../src/offline/content';
import { OfflineUnavailableError } from '../../src/offline/fallback';
import { SPACE, usePalette } from '../../src/theme';

/** Modelos 3D aprobados: se abren en el visor táctil (ADR 0041). */
export default function ModelsScreen() {
  const t = useT();
  const router = useRouter();
  const palette = usePalette();
  const models = useModels();
  // Se vuelve a leer lo descargado tras cada descarga o borrado.
  useDownloadsStore((state) => state.revision);
  const downloaded = new Set(downloadedPacks().map((pack) => pack.assetId));

  const header = (
    <View style={styles.header}>
      <AppText variant="muted">{t('models.description')}</AppText>
    </View>
  );
  if (models.isPending) return <LoadingState />;
  if (models.isError) {
    return models.error instanceof OfflineUnavailableError ? (
      <View style={[styles.screen, { backgroundColor: palette.surface }]}>
        <View style={styles.header}>
          <Notice tone="warning" text={t('common.offlineUnavailable')} />
        </View>
      </View>
    ) : (
      <ErrorState onRetry={() => void models.refetch()} />
    );
  }
  const renderItem = ({ item }: { item: AnatomicalAsset }) => (
    <ListItem
      title={item.title}
      subtitle={`${item.provenance.license} · ${item.provenance.code}`}
      onPress={() => router.push(routes.viewer(item.id))}
      right={
        <View style={styles.badges}>
          {downloaded.has(item.id) ? <Badge label={t('models.downloaded')} tone="success" /> : null}
          {item.is_fictitious ? <Badge label={t('common.fictitiousBadge')} tone="warning" /> : null}
        </View>
      }
      testID={`model-${item.id}`}
    />
  );
  return (
    <FlatList
      style={{ backgroundColor: palette.surface }}
      data={models.data}
      keyExtractor={(item) => item.id}
      renderItem={renderItem}
      ListHeaderComponent={header}
      ListEmptyComponent={<EmptyState message={t('models.empty')} />}
    />
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { padding: SPACE.lg },
  badges: { gap: SPACE.xs, alignItems: 'flex-end' },
});
