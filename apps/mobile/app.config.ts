import type { ExpoConfig } from 'expo/config';
import { type ConfigPlugin, withAndroidManifest } from 'expo/config-plugins';

/**
 * Variante de las pruebas en emulador y simulador (APP_VARIANT=e2e, solo en la CI): la app
 * habla con el backend de la propia máquina por HTTP. Las demás compilaciones solo admiten
 * HTTPS en Android; en iOS, ATS ya permite la red local (localhost).
 */
const E2E = process.env.APP_VARIANT === 'e2e';

const withLocalHttp: ConfigPlugin = (config) =>
  withAndroidManifest(config, (mod) => {
    const application = mod.modResults.manifest.application?.[0];
    if (application) application.$['android:usesCleartextTraffic'] = 'true';
    return mod;
  });

const config: ExpoConfig = {
  name: 'ANATOMY LAB 3D',
  slug: 'anatomy-lab-3d',
  scheme: 'anatomylab3d',
  version: '0.5.0',
  orientation: 'default',
  userInterfaceStyle: 'automatic',
  ios: { bundleIdentifier: 'com.anatomylab3d.app', supportsTablet: true },
  android: { package: 'com.anatomylab3d.app' },
  plugins: ['expo-router'],
};

export default E2E ? withLocalHttp(config) : config;
