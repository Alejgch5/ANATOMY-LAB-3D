import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { MIN_TOUCH, RADIUS, SPACE, usePalette } from '../theme';
import { AppText } from './AppText';

export interface ButtonProps {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
  disabled?: boolean;
  busy?: boolean;
  testID?: string;
  /** Nombre para los lectores de pantalla si el texto no basta (p. ej., «Borrar: <modelo>»). */
  accessibilityLabel?: string;
  accessibilityHint?: string;
}

export function Button({
  label,
  onPress,
  variant = 'primary',
  disabled = false,
  busy = false,
  testID,
  accessibilityLabel,
  accessibilityHint,
}: ButtonProps) {
  const palette = usePalette();
  const inactive = disabled || busy;
  const background =
    variant === 'primary' ? palette.brand : variant === 'danger' ? palette.danger : 'transparent';
  const foreground =
    variant === 'primary'
      ? palette.brandFg
      : variant === 'danger'
        ? palette.surface
        : palette.brand;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: inactive, busy }}
      disabled={inactive}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [
        styles.button,
        {
          backgroundColor: background,
          borderColor: variant === 'secondary' ? palette.borderStrong : background,
          opacity: inactive ? 0.55 : pressed ? 0.8 : 1,
        },
      ]}
    >
      <View style={styles.content}>
        {busy ? <ActivityIndicator color={foreground} /> : null}
        <AppText variant="label" style={{ color: foreground }}>
          {label}
        </AppText>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: MIN_TOUCH,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    paddingHorizontal: SPACE.lg,
    justifyContent: 'center',
  },
  content: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: SPACE.sm },
});
