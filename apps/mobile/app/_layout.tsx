import { QueryClientProvider } from '@tanstack/react-query';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { useSyncManager } from '../src/hooks/useSyncManager';
import { useT } from '../src/i18n';
import { queryClient } from '../src/services/queryClient';
import { bootstrapSession } from '../src/services/session';
import { useColorSchemeName, usePalette } from '../src/theme';
import { trace } from '../src/diagnostics';

export default function RootLayout() {
  const t = useT();
  const scheme = useColorSchemeName();
  const palette = usePalette();
  useEffect(() => {
    trace('raíz montada');
    void bootstrapSession();
  }, []);
  useSyncManager();
  const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
  const theme = {
    ...base,
    colors: {
      ...base.colors,
      primary: palette.brand,
      background: palette.surface,
      card: palette.surfaceRaised,
      text: palette.fg,
      border: palette.border,
    },
  };
  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider value={theme}>
          <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
          <Stack screenOptions={{ headerBackButtonDisplayMode: 'minimal' }}>
            <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
            <Stack.Screen name="structures/[id]" options={{ title: t('structure.title') }} />
            <Stack.Screen name="systems/[code]" options={{ title: t('explore.systems') }} />
            <Stack.Screen name="regions/[code]" options={{ title: t('explore.regions') }} />
            <Stack.Screen name="viewer/[assetId]" options={{ title: t('models.title') }} />
            <Stack.Screen name="attempts/[id]" options={{ title: t('assessments.attemptTitle') }} />
            <Stack.Screen
              name="activities/[kind]/[slug]"
              options={{ title: t('learning.activityTitle') }}
            />
            <Stack.Screen name="downloads" options={{ title: t('downloads.title') }} />
            <Stack.Screen name="credits" options={{ title: t('credits.title') }} />
            <Stack.Screen
              name="login"
              options={{ title: t('auth.loginTitle'), presentation: 'modal' }}
            />
            <Stack.Screen
              name="register"
              options={{ title: t('auth.registerTitle'), presentation: 'modal' }}
            />
          </Stack>
        </ThemeProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
