import type { BridgeCommand, BridgeLayer } from '@anatomy-lab/viewer-bridge/protocol';
import { Modal, Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText, Button } from '../../components';
import { useT } from '../../i18n';
import { MIN_TOUCH, RADIUS, SPACE, usePalette } from '../../theme';
import { layerName } from '../anatomy/text';

export interface LayersSheetProps {
  visible: boolean;
  layers: readonly BridgeLayer[];
  send: (command: BridgeCommand) => void;
  onClose: () => void;
}

/** Capas del modelo: mostrar u ocultar cada una (con cuántas estructuras tiene). */
export function LayersSheet({ visible, layers, send, onClose }: LayersSheetProps) {
  const t = useT();
  const palette = usePalette();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel={t('common.close')} />
      <View
        style={[
          styles.sheet,
          { backgroundColor: palette.surfaceRaised, paddingBottom: insets.bottom + SPACE.lg },
        ]}
        testID="layers-sheet"
      >
        <AppText variant="heading">{t('viewer.layers')}</AppText>
        <ScrollView>
          {layers
            .filter((layer) => layer.structures > 0)
            .map((layer) => (
              <View key={layer.layer} style={[styles.row, { borderBottomColor: palette.border }]}>
                <View style={styles.text}>
                  <AppText>{layerName(t, layer.layer)}</AppText>
                  <AppText variant="small">
                    {t('common.structures', { count: layer.structures })}
                  </AppText>
                </View>
                <Switch
                  accessibilityLabel={layerName(t, layer.layer)}
                  value={layer.visible}
                  onValueChange={(visible) =>
                    send({ type: 'setLayerVisible', layer: layer.layer, visible })
                  }
                  testID={`layer-${layer.layer}`}
                />
              </View>
            ))}
        </ScrollView>
        <Button label={t('common.close')} variant="secondary" onPress={onClose} />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)' },
  sheet: {
    maxHeight: '70%',
    borderTopLeftRadius: RADIUS.lg,
    borderTopRightRadius: RADIUS.lg,
    padding: SPACE.lg,
    gap: SPACE.md,
  },
  row: {
    minHeight: MIN_TOUCH + SPACE.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  text: { flex: 1 },
});
