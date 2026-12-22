import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { SPACE, usePalette } from '../theme';

export interface ScreenProps {
  children: ReactNode;
  /** Contenido desplazable (por defecto) o fijo (listas virtualizadas, visor). */
  scroll?: boolean;
  padded?: boolean;
  testID?: string;
}

/** Contenedor de pantalla con el fondo del tema. La cabecera la pone la navegación. */
export function Screen({ children, scroll = true, padded = true, testID }: ScreenProps) {
  const palette = usePalette();
  const style = [styles.base, { backgroundColor: palette.surface }];
  if (!scroll) {
    return (
      <View style={[style, padded && styles.padded]} testID={testID}>
        {children}
      </View>
    );
  }
  return (
    <ScrollView
      style={style}
      contentContainerStyle={[padded && styles.padded, styles.gap]}
      keyboardShouldPersistTaps="handled"
      testID={testID}
    >
      {children}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  base: { flex: 1 },
  padded: { padding: SPACE.lg },
  gap: { gap: SPACE.lg },
});
