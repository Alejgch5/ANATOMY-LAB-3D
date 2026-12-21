// @ts-check
const { getDefaultConfig } = require('expo/metro-config');

/**
 * Metro con la configuración de Expo, que detecta el monorepositorio pnpm por sí misma
 * (carpetas vigiladas y resolución de paquetes enlazados).
 *
 * @type {import('expo/metro-config').MetroConfig}
 */
const config = getDefaultConfig(__dirname);

// La página del visor 3D (@anatomy-lab/viewer-bridge/viewer.html) viaja como recurso de la app:
// se copia al almacenamiento del dispositivo y se abre en la WebView (ADR 0041).
config.resolver.assetExts.push('html');

module.exports = config;
