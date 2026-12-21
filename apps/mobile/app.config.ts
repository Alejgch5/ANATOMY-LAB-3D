import type { ExpoConfig } from 'expo/config';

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

export default config;
