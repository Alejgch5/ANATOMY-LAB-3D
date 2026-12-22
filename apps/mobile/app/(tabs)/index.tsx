import type { AnatomicalRegion, AnatomicalSystem } from '@anatomy-lab/api-client';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { SectionList, StyleSheet, View } from 'react-native';

import {
  AppText,
  ErrorState,
  ListItem,
  LoadingState,
  Notice,
  TextField,
} from '../../src/components';
import { MIN_QUERY_LENGTH, useRegions, useSystems } from '../../src/features/anatomy/api';
import { StructureList } from '../../src/features/anatomy/StructureList';
import { useDebouncedValue } from '../../src/hooks/useDebouncedValue';
import { localized, useLocale, useT } from '../../src/i18n';
import { routes } from '../../src/navigation/routes';
import { OfflineUnavailableError } from '../../src/offline/fallback';
import { SPACE, usePalette } from '../../src/theme';

type Entry =
  { kind: 'system'; item: AnatomicalSystem } | { kind: 'region'; item: AnatomicalRegion };

/** Atlas: búsqueda y exploración por sistemas y por regiones. */
export default function AtlasScreen() {
  const t = useT();
  const locale = useLocale();
  const router = useRouter();
  const palette = usePalette();
  const [text, setText] = useState('');
  const search = useDebouncedValue(text.trim());
  const systems = useSystems();
  const regions = useRegions();
  const searching = search.length >= MIN_QUERY_LENGTH;

  const sections = [
    {
      title: t('explore.systems'),
      data: (systems.data ?? []).map((item): Entry => ({ kind: 'system', item })),
    },
    {
      title: t('explore.regions'),
      data: (regions.data ?? [])
        .filter((region) => !region.parent)
        .map((item): Entry => ({ kind: 'region', item })),
    },
  ];
  const catalogError = systems.error ?? regions.error;

  return (
    <View style={[styles.screen, { backgroundColor: palette.surface }]}>
      <View style={styles.search}>
        <TextField
          label={t('explore.title')}
          placeholder={t('explore.searchPlaceholder')}
          value={text}
          onChangeText={setText}
          autoCorrect={false}
          autoCapitalize="none"
          returnKeyType="search"
          testID="atlas-search"
        />
        {text.trim().length > 0 && !searching ? (
          <AppText variant="small">{t('explore.searchHint', { min: MIN_QUERY_LENGTH })}</AppText>
        ) : null}
      </View>
      {searching ? (
        <StructureList
          filters={{ search }}
          emptyMessage={t('explore.noResults', { query: search })}
        />
      ) : systems.isPending || regions.isPending ? (
        <LoadingState />
      ) : catalogError ? (
        catalogError instanceof OfflineUnavailableError ? (
          <View style={styles.padded}>
            <Notice tone="warning" text={t('common.offlineUnavailable')} />
          </View>
        ) : (
          <ErrorState
            onRetry={() => {
              void systems.refetch();
              void regions.refetch();
            }}
          />
        )
      ) : (
        <SectionList
          sections={sections}
          keyExtractor={(entry) => `${entry.kind}-${entry.item.code}`}
          renderSectionHeader={({ section }) => (
            <View style={[styles.header, { backgroundColor: palette.surfaceMuted }]}>
              <AppText variant="heading">{section.title}</AppText>
            </View>
          )}
          renderItem={({ item: entry }) => (
            <ListItem
              title={localized(entry.item.name, locale) || entry.item.code}
              subtitle={t('common.structures', {
                count:
                  entry.kind === 'region'
                    ? entry.item.total_structure_count
                    : entry.item.structure_count,
              })}
              onPress={() =>
                router.push(
                  entry.kind === 'system'
                    ? routes.system(entry.item.code)
                    : routes.region(entry.item.code),
                )
              }
              testID={`${entry.kind}-${entry.item.code}`}
            />
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  search: { padding: SPACE.lg, gap: SPACE.xs },
  padded: { padding: SPACE.lg },
  header: { paddingHorizontal: SPACE.lg, paddingVertical: SPACE.sm },
});
