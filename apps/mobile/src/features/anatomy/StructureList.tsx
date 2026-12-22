import type { StructureSummary } from '@anatomy-lab/api-client';
import { useRouter } from 'expo-router';
import type { ReactElement } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';

import {
  Badge,
  Button,
  EmptyState,
  ErrorState,
  ListItem,
  LoadingState,
  Notice,
} from '../../components';
import { localized, useLocale, useT } from '../../i18n';
import { routes } from '../../navigation/routes';
import { OfflineUnavailableError } from '../../offline/fallback';
import { SPACE } from '../../theme';
import { type StructureFilters, useStructureList } from './api';
import { typeName } from './text';

export interface StructureListProps {
  filters: StructureFilters;
  header?: ReactElement | null;
  emptyMessage?: string;
}

/** Lista paginada de estructuras publicadas (o descargadas, sin conexión). */
export function StructureList({ filters, header, emptyMessage }: StructureListProps) {
  const t = useT();
  const locale = useLocale();
  const router = useRouter();
  const query = useStructureList(filters);
  const pages = query.data?.pages ?? [];
  const items = pages.flatMap((page) => page.results);
  const offline = pages.some((page) => page.offline);

  const renderItem = ({ item }: { item: StructureSummary }) => (
    <ListItem
      title={localized(item.name, locale) || item.code}
      subtitle={typeName(t, item.type)}
      onPress={() => router.push(routes.structure(item.id))}
      right={
        item.is_fictitious ? <Badge label={t('common.fictitiousBadge')} tone="warning" /> : null
      }
      testID={`structure-${item.id}`}
    />
  );

  let footer: ReactElement | null = null;
  if (query.isPending) footer = <LoadingState />;
  else if (query.isError) {
    footer =
      query.error instanceof OfflineUnavailableError ? (
        <View style={styles.padded}>
          <Notice tone="warning" text={t('common.offlineUnavailable')} />
        </View>
      ) : (
        <ErrorState onRetry={() => void query.refetch()} />
      );
  } else if (items.length === 0) {
    footer = <EmptyState message={emptyMessage ?? t('explore.empty')} />;
  } else if (query.hasNextPage) {
    footer = (
      <View style={styles.padded}>
        <Button
          label={t('explore.loadMore')}
          variant="secondary"
          busy={query.isFetchingNextPage}
          onPress={() => void query.fetchNextPage()}
        />
      </View>
    );
  }

  return (
    <FlatList
      data={items}
      keyExtractor={(item) => item.id}
      renderItem={renderItem}
      ListHeaderComponent={
        <>
          {header}
          {offline ? (
            <View style={styles.padded}>
              <Notice text={t('explore.offlineScope')} />
            </View>
          ) : null}
        </>
      }
      ListFooterComponent={footer ?? undefined}
      onEndReached={() => {
        if (query.hasNextPage && !query.isFetchingNextPage) void query.fetchNextPage();
      }}
      onEndReachedThreshold={0.5}
      keyboardShouldPersistTaps="handled"
    />
  );
}

const styles = StyleSheet.create({ padded: { padding: SPACE.lg } });
