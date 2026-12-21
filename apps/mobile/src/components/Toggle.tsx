import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, View } from 'react-native';

import { MIN_TOUCH, SPACE, usePalette } from '../theme';
import { AppText } from './AppText';

export interface ToggleProps {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  testID?: string;
}

/** Casilla de una lista de opciones que se pueden marcar varias a la vez. */
export function Toggle({ label, hint, checked, onChange, testID }: ToggleProps) {
  const palette = usePalette();
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      accessibilityLabel={hint ? `${label}. ${hint}` : label}
      onPress={() => onChange(!checked)}
      testID={testID}
      style={styles.row}
    >
      <Ionicons
        name={checked ? 'checkbox' : 'square-outline'}
        size={24}
        color={checked ? palette.brand : palette.fgMuted}
      />
      <View style={styles.text}>
        <AppText>{label}</AppText>
        {hint ? <AppText variant="small">{hint}</AppText> : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: MIN_TOUCH,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.sm,
    paddingVertical: SPACE.xs,
  },
  text: { flex: 1 },
});
