import Constants from 'expo-constants';

import { type AppConfig, resolveConfig } from './config';

let cached: AppConfig | null = null;

/** Configuración de la app (ver config.ts): variables del build o el ordenador de Metro. */
export function appConfig(): AppConfig {
  cached ??= resolveConfig({
    apiUrl: process.env.EXPO_PUBLIC_API_URL,
    assetUrl: process.env.EXPO_PUBLIC_ASSET_URL,
    hostUri: Constants.expoConfig?.hostUri,
  });
  return cached;
}
