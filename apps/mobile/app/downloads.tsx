import type { OfflinePack } from '@anatomy-lab/api-client';
import { useQuery } from '@tanstack/react-query';
import { Alert, StyleSheet, View } from 'react-native';

import { AppText, Badge, Button, LoadingState, Notice, Screen } from '../src/components';
import {
  clearModelCache,
  deleteAllDownloads,
  deleteDownload,
  type DownloadError,
  type DownloadTask,
  offlineKeys,
  startDownload,
  useDownloadsStore,
} from '../src/features/downloads/manager';
import {
  formatBytes,
  formatDateTime,
  type Locale,
  type Translate,
  useLocale,
  useT,
} from '../src/i18n';
import { isNetworkError } from '../src/offline/fallback';
import {
  fetchPacks,
  packSize,
  packStatus,
  type PackStatus,
  planPack,
  storageUsage,
} from '../src/offline/packs';
import { type PackRecord, readIndex } from '../src/offline/storage';
import { resumeSync } from '../src/services/sync';
import { usePreferences } from '../src/stores/preferences';
import { useSessionStore } from '../src/stores/session';
import { useSyncStore } from '../src/stores/sync';
import { SPACE, usePalette } from '../src/theme';

function errorText(t: Translate, locale: Locale, error: DownloadError): string {
  switch (error.code) {
    case 'space':
      return t('downloads.noSpace', {
        needed: formatBytes(error.needed, locale),
        free: formatBytes(error.free, locale),
      });
    case 'integrity':
      return t('downloads.integrity');
    case 'unsupported':
      return t('downloads.unsupported');
    case 'network':
      return t('downloads.failed', { reason: t('common.needsConnection') });
    case 'failed':
      return t('downloads.failed', { reason: error.message });
  }
}

function confirm(t: Translate, message: string, onConfirm: () => void): void {
  Alert.alert(t('downloads.title'), message, [
    { text: t('common.cancel'), style: 'cancel' },
    { text: t('downloads.remove'), style: 'destructive', onPress: onConfirm },
  ]);
}

interface PackRowProps {
  title: string;
  fictitious: boolean;
  /** downloaded: descargado, sin poder compararlo con el servidor (sin conexión). */
  status: PackStatus | 'retired' | 'downloaded';
  details: string;
  task: DownloadTask | undefined;
  onDownload?: () => void;
  onRemove?: () => void;
  testID: string;
}

function PackRow({
  title,
  fictitious,
  status,
  details,
  task,
  onDownload,
  onRemove,
  testID,
}: PackRowProps) {
  const t = useT();
  const locale = useLocale();
  const palette = usePalette();
  const running = task?.running ?? false;
  return (
    <View style={[styles.row, { borderBottomColor: palette.border }]} testID={testID}>
      <AppText variant="label">{title}</AppText>
      <AppText variant="small">{details}</AppText>
      <View style={styles.badges}>
        {status === 'current' ? <Badge label={t('downloads.upToDate')} tone="success" /> : null}
        {status === 'outdated' ? <Badge label={t('downloads.outdated')} tone="warning" /> : null}
        {fictitious ? <Badge label={t('common.fictitiousBadge')} tone="warning" /> : null}
      </View>
      {status === 'unsupported' ? (
        <Notice tone="warning" text={t('downloads.unsupported')} />
      ) : null}
      {status === 'retired' ? <Notice text={t('downloads.retired')} /> : null}
      {running ? (
        <AppText testID={`${testID}-progress`}>
          {t('downloads.progress', { percent: Math.round((task?.progress ?? 0) * 100) })}
        </AppText>
      ) : null}
      {task?.error ? (
        <Notice tone="danger" text={errorText(t, locale, task.error)} testID={`${testID}-error`} />
      ) : null}
      <View style={styles.actions}>
        {onDownload && (status === 'available' || status === 'outdated') ? (
          <Button
            label={status === 'outdated' ? t('downloads.update') : t('downloads.download')}
            accessibilityLabel={`${status === 'outdated' ? t('downloads.update') : t('downloads.download')}: ${title}`}
            busy={running}
            onPress={onDownload}
            testID={`${testID}-download`}
          />
        ) : null}
        {onRemove ? (
          <Button
            label={t('downloads.remove')}
            accessibilityLabel={`${t('downloads.remove')}: ${title}`}
            variant="danger"
            disabled={running}
            onPress={onRemove}
            testID={`${testID}-remove`}
          />
        ) : null}
      </View>
    </View>
  );
}

function SyncStatus() {
  const t = useT();
  const locale = useLocale();
  const signedIn = useSessionStore((state) => state.user !== null);
  const { pending, rejected, lastSyncAt, syncing, failed } = useSyncStore();
  if (!signedIn) return <AppText variant="muted">{t('downloads.signInToSync')}</AppText>;
  return (
    <View style={styles.block} testID="sync-status">
      <AppText>
        {pending > 0 ? t('downloads.syncPending', { count: pending }) : t('downloads.syncDone')}
      </AppText>
      {failed && pending > 0 ? <Notice tone="warning" text={t('downloads.syncFailed')} /> : null}
      {rejected.length > 0 ? (
        <View style={styles.block}>
          <Notice tone="warning" text={t('downloads.syncRejected', { count: rejected.length })} />
          {rejected.map(({ event, reason }) => (
            <AppText key={event.id} variant="small">
              {event.slug}: {t(`downloads.rejectedReasons.${reason ?? 'unknown'}`)}
            </AppText>
          ))}
        </View>
      ) : null}
      {lastSyncAt ? (
        <AppText variant="small">
          {t('downloads.lastSync', { date: formatDateTime(lastSyncAt, locale) })}
        </AppText>
      ) : null}
      <Button
        label={syncing ? t('downloads.syncing') : t('downloads.syncNow')}
        variant="secondary"
        busy={syncing}
        disabled={pending === 0}
        onPress={() => void resumeSync()}
        testID="sync-now"
      />
    </View>
  );
}

/**
 * Descargas sin conexión (ADR 0043): modelos con sus fichas y actividades, versiones,
 * espacio, borrado, caché del visor y estado de la sincronización del progreso.
 */
export default function DownloadsScreen() {
  const t = useT();
  const locale = useLocale();
  const quality = usePreferences((state) => state.quality);
  const tasks = useDownloadsStore((state) => state.tasks);
  // Lo descargado se lee del disco en cada cambio (descarga o borrado).
  useDownloadsStore((state) => state.revision);
  const packs = useQuery({ queryKey: offlineKeys.packs, queryFn: fetchPacks });
  const records = readIndex().packs;
  const usage = storageUsage();
  const offline = packs.isError && isNetworkError(packs.error);
  const served = new Set(packs.data?.map((pack) => pack.id));
  const retired = Object.values(records).filter(
    (record) => packs.isSuccess && !served.has(record.assetId),
  );

  const facts = (size: number, structures: number, activities: number) =>
    [
      formatBytes(size, locale),
      t('common.structures', { count: structures }),
      t('downloads.activities', { count: activities }),
    ].join(' · ');

  const removeRow = (record: PackRecord) => () =>
    confirm(t, t('downloads.confirmRemove', { title: record.title }), () =>
      deleteDownload(record.assetId),
    );

  const serverRow = (pack: OfflinePack) => {
    const record = records[pack.id];
    const status = packStatus(pack, record, quality);
    const size = record ? packSize(record) : planPack(pack, undefined, quality).bytes;
    return (
      <PackRow
        key={pack.id}
        title={pack.title}
        fictitious={pack.is_fictitious}
        status={status}
        details={facts(size, pack.structures, pack.activities)}
        task={tasks[pack.id]}
        onDownload={() => void startDownload(pack, quality)}
        onRemove={record ? removeRow(record) : undefined}
        testID={`pack-${pack.id}`}
      />
    );
  };

  const localRow = (record: PackRecord, status: 'retired' | 'downloaded') => (
    <PackRow
      key={record.assetId}
      title={record.title}
      fictitious={record.isFictitious}
      status={status}
      details={facts(packSize(record), record.structures, record.activities)}
      task={tasks[record.assetId]}
      onRemove={removeRow(record)}
      testID={`pack-${record.assetId}`}
    />
  );

  return (
    <Screen testID="downloads-screen">
      <AppText variant="muted">{t('downloads.description')}</AppText>

      <View style={styles.block}>
        <AppText variant="heading">{t('downloads.storage')}</AppText>
        <AppText testID="storage-used">
          {t('downloads.used', { size: formatBytes(usage.packs + usage.cache, locale) })}
        </AppText>
        <AppText variant="small">
          {t('downloads.free', { size: formatBytes(usage.free, locale) })}
        </AppText>
      </View>

      <View style={styles.block}>
        <AppText variant="heading">{t('downloads.sync')}</AppText>
        <SyncStatus />
      </View>

      <View style={styles.block}>
        <AppText variant="heading">{t('downloads.packs')}</AppText>
        {packs.isPending ? <LoadingState /> : null}
        {offline ? <Notice tone="warning" text={t('downloads.offlineList')} /> : null}
        {packs.isError && !offline ? (
          <Notice tone="danger" text={t('common.error')} testID="packs-error" />
        ) : null}
        {packs.data?.length === 0 ? (
          <AppText variant="muted">{t('downloads.noPacks')}</AppText>
        ) : null}
        {packs.data?.map(serverRow)}
        {packs.isError
          ? Object.values(records).map((record) => localRow(record, 'downloaded'))
          : null}
        {retired.map((record) => localRow(record, 'retired'))}
      </View>

      <View style={styles.block}>
        <AppText variant="heading">{t('downloads.cache')}</AppText>
        <AppText variant="small">
          {t('downloads.cacheSize', { size: formatBytes(usage.cache, locale) })}
        </AppText>
        <Button
          label={t('downloads.clearCache')}
          variant="secondary"
          disabled={usage.cache === 0}
          onPress={clearModelCache}
          testID="clear-cache"
        />
      </View>

      {Object.keys(records).length > 0 ? (
        <Button
          label={t('downloads.removeAll')}
          variant="danger"
          onPress={() => confirm(t, t('downloads.confirmRemoveAll'), deleteAllDownloads)}
          testID="remove-all"
        />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  block: { gap: SPACE.sm },
  row: { gap: SPACE.xs, paddingVertical: SPACE.md, borderBottomWidth: StyleSheet.hairlineWidth },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.xs },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.sm },
});
