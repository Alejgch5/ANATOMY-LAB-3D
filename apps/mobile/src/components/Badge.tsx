import { StyleSheet, View } from 'react-native';

import { RADIUS, SPACE, usePalette } from '../theme';
import { AppText } from './AppText';

/** Insignia con texto (FICTICIO, Descargado, Pendiente de revisión...). */
export function Badge({
  label,
  tone = 'brand',
}: {
  label: string;
  tone?: 'brand' | 'warning' | 'success';
}) {
  const palette = usePalette();
  const color = palette[tone];
  return (
    <View style={[styles.badge, { borderColor: color }]}>
      <AppText variant="small" style={{ color, fontWeight: '700' }}>
        {label}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderRadius: RADIUS.pill,
    paddingHorizontal: SPACE.sm,
    paddingVertical: 2,
  },
});
