import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { useT } from '../i18n';
import { SPACE, usePalette } from '../theme';
import { AppText } from './AppText';
import { Button } from './Button';

export function LoadingState({ label }: { label?: string }) {
  const t = useT();
  const palette = usePalette();
  return (
    <View
      style={styles.center}
      accessibilityRole="progressbar"
      accessibilityLabel={label ?? t('common.loading')}
    >
      <ActivityIndicator color={palette.brand} size="large" />
      <AppText variant="muted">{label ?? t('common.loading')}</AppText>
    </View>
  );
}

export function ErrorState({ message, onRetry }: { message?: string; onRetry?: () => void }) {
  const t = useT();
  return (
    <View style={styles.center}>
      <AppText tone="danger" accessibilityRole="alert" style={styles.text}>
        {message ?? t('common.error')}
      </AppText>
      {onRetry ? <Button label={t('common.retry')} onPress={onRetry} variant="secondary" /> : null}
    </View>
  );
}

export function EmptyState({ message }: { message: string }) {
  return (
    <View style={styles.center}>
      <AppText variant="muted" style={styles.text}>
        {message}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center', gap: SPACE.md, padding: SPACE.xl },
  text: { textAlign: 'center' },
});
