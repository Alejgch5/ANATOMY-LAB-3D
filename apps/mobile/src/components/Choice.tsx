import { Pressable, StyleSheet, View } from 'react-native';

import { MIN_TOUCH, RADIUS, SPACE, usePalette } from '../theme';
import { AppText } from './AppText';

export interface ChoiceProps<T extends string> {
  label: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
  testID?: string;
}

/** Grupo de opciones excluyentes (idioma, tema, nivel de detalle...). */
export function Choice<T extends string>({
  label,
  value,
  options,
  onChange,
  testID,
}: ChoiceProps<T>) {
  const palette = usePalette();
  return (
    <View
      style={styles.group}
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      testID={testID}
    >
      <AppText variant="label">{label}</AppText>
      <View style={styles.options}>
        {options.map((option) => {
          const selected = option.value === value;
          return (
            <Pressable
              key={option.value}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              accessibilityLabel={option.label}
              onPress={() => onChange(option.value)}
              testID={testID ? `${testID}-${option.value}` : undefined}
              style={[
                styles.option,
                {
                  borderColor: selected ? palette.brand : palette.borderStrong,
                  backgroundColor: selected ? palette.surfaceMuted : 'transparent',
                },
              ]}
            >
              <AppText style={{ color: selected ? palette.brand : palette.fg }}>
                {option.label}
              </AppText>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: SPACE.sm },
  options: { gap: SPACE.sm },
  option: {
    minHeight: MIN_TOUCH,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACE.md,
    justifyContent: 'center',
  },
});
