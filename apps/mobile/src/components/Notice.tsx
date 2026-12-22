import { StyleSheet, View } from 'react-native';

import { RADIUS, SPACE, usePalette } from '../theme';
import { AppText } from './AppText';

export interface NoticeProps {
  text: string;
  tone?: 'info' | 'warning' | 'danger' | 'success';
  testID?: string;
}

/** Aviso con texto (nunca solo color): sin conexión, contenido ficticio, errores... */
export function Notice({ text, tone = 'info', testID }: NoticeProps) {
  const palette = usePalette();
  const color =
    tone === 'warning'
      ? palette.warning
      : tone === 'danger'
        ? palette.danger
        : tone === 'success'
          ? palette.success
          : palette.brand;
  return (
    <View
      accessibilityRole={tone === 'danger' ? 'alert' : 'text'}
      testID={testID}
      style={[styles.box, { borderColor: color, backgroundColor: palette.surfaceMuted }]}
    >
      <AppText variant="muted" style={{ color: palette.fg }}>
        {text}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderLeftWidth: 4, borderRadius: RADIUS.sm, padding: SPACE.md },
});
