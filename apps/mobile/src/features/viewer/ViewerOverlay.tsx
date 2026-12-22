import type { AssetManifest } from '@anatomy-lab/api-client';
import type { BridgeCommand, BridgeState } from '@anatomy-lab/viewer-bridge/protocol';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText, Button } from '../../components';
import { localized, type MessageKey, useLocale, useT } from '../../i18n';
import { routes } from '../../navigation/routes';
import { RADIUS, SPACE, usePalette } from '../../theme';
import { typeName } from '../anatomy/text';
import { LayersSheet } from './LayersSheet';

const VIEWS = ['ANTERIOR', 'POSTERIOR', 'LEFT', 'RIGHT', 'SUPERIOR', 'INFERIOR'] as const;

export interface Selection {
  id: string;
  laterality: 'LEFT' | 'RIGHT' | null;
}

export interface ViewerOverlayProps {
  manifest: AssetManifest;
  state: BridgeState | null;
  send: (command: BridgeCommand) => void;
  selection: Selection | null;
  onClearSelection: () => void;
}

/** Controles nativos sobre el visor: estructura seleccionada, capas, vistas y atribución. */
export function ViewerOverlay({
  manifest,
  state,
  send,
  selection,
  onClearSelection,
}: ViewerOverlayProps) {
  const t = useT();
  const locale = useLocale();
  const router = useRouter();
  const palette = usePalette();
  const insets = useSafeAreaInsets();
  const [layersOpen, setLayersOpen] = useState(false);
  const [viewsOpen, setViewsOpen] = useState(false);
  const node = selection ? manifest.nodes.find((item) => item.structure_id === selection.id) : null;
  const name = node ? localized(node.name, locale) || node.structure_code : null;

  return (
    <>
      <View
        style={[
          styles.panel,
          {
            backgroundColor: palette.surfaceRaised,
            borderColor: palette.border,
            bottom: insets.bottom + SPACE.sm,
          },
        ]}
        testID="viewer-panel"
      >
        {selection && name && node ? (
          <View style={styles.selection} testID="viewer-selection">
            <AppText variant="small">{t('viewer.selected')}</AppText>
            <AppText variant="heading">{name}</AppText>
            <AppText variant="muted">
              {[
                typeName(t, node.type),
                selection.laterality ? t(`viewer.side.${selection.laterality}`) : '',
              ]
                .filter(Boolean)
                .join(' · ')}
            </AppText>
            <View style={styles.row}>
              <Button
                label={t('viewer.openCard')}
                onPress={() => router.push(routes.structure(selection.id))}
                testID="viewer-open-card"
              />
              <Button
                label={t('viewer.isolate')}
                variant="secondary"
                onPress={() => send({ type: 'isolate', ids: [selection.id], mode: 'ghost' })}
              />
              <Button
                label={t('viewer.hide')}
                variant="secondary"
                onPress={() => {
                  send({ type: 'hide', ids: [selection.id] });
                  send({ type: 'select', id: null });
                  onClearSelection();
                }}
              />
            </View>
          </View>
        ) : (
          <AppText variant="muted">{t('viewer.tapHint')}</AppText>
        )}
        <View style={styles.row}>
          <Button
            label={t('viewer.layers')}
            variant="ghost"
            onPress={() => setLayersOpen(true)}
            testID="viewer-layers"
          />
          <Button label={t('viewer.views')} variant="ghost" onPress={() => setViewsOpen(true)} />
          <Button
            label={t('viewer.showAll')}
            variant="ghost"
            onPress={() => {
              send({ type: 'clearIsolation' });
              send({ type: 'showAll' });
            }}
          />
          <Button
            label={t('viewer.reset')}
            variant="ghost"
            onPress={() => {
              send({ type: 'resetAll' });
              onClearSelection();
            }}
          />
        </View>
        {state && state.hidden > 0 ? (
          <AppText variant="small">{t('viewer.hidden', { count: state.hidden })}</AppText>
        ) : null}
        <AppText variant="small" numberOfLines={2}>
          {t('viewer.license', {
            attribution: manifest.provenance.attribution,
            license: manifest.provenance.license,
          })}
        </AppText>
      </View>
      <LayersSheet
        visible={layersOpen}
        layers={state?.layers ?? []}
        send={send}
        onClose={() => setLayersOpen(false)}
      />
      <Modal
        visible={viewsOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setViewsOpen(false)}
      >
        <Pressable
          style={styles.backdrop}
          onPress={() => setViewsOpen(false)}
          accessibilityLabel={t('common.close')}
        >
          <View style={[styles.views, { backgroundColor: palette.surfaceRaised }]}>
            <AppText variant="heading">{t('viewer.views')}</AppText>
            {VIEWS.map((view) => (
              <Button
                key={view}
                label={t(`viewer.view.${view}` as MessageKey)}
                variant="secondary"
                onPress={() => {
                  send({ type: 'setView', view });
                  setViewsOpen(false);
                }}
              />
            ))}
          </View>
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  panel: {
    position: 'absolute',
    left: SPACE.sm,
    right: SPACE.sm,
    borderWidth: 1,
    borderRadius: RADIUS.lg,
    padding: SPACE.md,
    gap: SPACE.sm,
  },
  selection: { gap: SPACE.xs },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.sm },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'center',
    padding: SPACE.xl,
  },
  views: { borderRadius: RADIUS.lg, padding: SPACE.lg, gap: SPACE.sm },
});
