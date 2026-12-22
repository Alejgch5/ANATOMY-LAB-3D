import { Ionicons } from '@expo/vector-icons';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { MIN_TOUCH, SPACE, usePalette } from '../theme';
import { AppText } from './AppText';

export interface ListItemProps {
  title: string;
  subtitle?: string | null;
  onPress?: () => void;
  right?: ReactNode;
  testID?: string;
}

/** Fila táctil de una lista (estructura, sistema, modelo...). */
export function ListItem({ title, subtitle, onPress, right, testID }: ListItemProps) {
  const palette = usePalette();
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={subtitle ? `${title}. ${subtitle}` : title}
      disabled={!onPress}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [
        styles.row,
        {
          borderBottomColor: palette.border,
          backgroundColor: pressed ? palette.surfaceMuted : 'transparent',
        },
      ]}
    >
      <View style={styles.text}>
        <AppText>{title}</AppText>
        {subtitle ? <AppText variant="muted">{subtitle}</AppText> : null}
      </View>
      {right}
      {onPress ? <Ionicons name="chevron-forward" size={18} color={palette.fgMuted} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: MIN_TOUCH + SPACE.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.md,
    paddingHorizontal: SPACE.lg,
    paddingVertical: SPACE.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  text: { flex: 1, gap: 2 },
});
