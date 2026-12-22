/**
 * Direcciones del backend y de los modelos 3D.
 *
 * - En producción vienen de las variables públicas del build (EXPO_PUBLIC_API_URL y
 *   EXPO_PUBLIC_ASSET_URL), que Expo incrusta al empaquetar.
 * - En desarrollo, si no se definen, se deducen del ordenador que sirve la app con Metro (el
 *   mismo que ejecuta Docker Compose): la API en el puerto 8000 y los modelos de desarrollo en
 *   el servidor web de Vite (puerto 5173). Así basta con escanear el código QR de Expo.
 */

export interface AppConfig {
  /** Origen de la API, sin barra final (p. ej. http://192.168.1.20:8000). */
  apiUrl: string;
  /** Origen desde el que se resuelven las URL relativas de los modelos (/dev-assets/...). */
  assetUrl: string;
}

export interface ConfigSources {
  apiUrl?: string | undefined;
  assetUrl?: string | undefined;
  /** Host:puerto de Metro que da Expo en desarrollo (Constants.expoConfig.hostUri). */
  hostUri?: string | null | undefined;
}

export const DEV_API_PORT = 8000;
export const DEV_ASSET_PORT = 5173;

function trimSlash(url: string): string {
  return url.replace(/\/+$/, '');
}

function hostOf(hostUri: string | null | undefined): string | null {
  if (!hostUri) return null;
  const host = hostUri
    .replace(/^[a-z]+:\/\//i, '')
    .split('/')[0]
    ?.split(':')[0];
  return host ? host : null;
}

export function resolveConfig(sources: ConfigSources): AppConfig {
  const host = hostOf(sources.hostUri) ?? 'localhost';
  const apiUrl = sources.apiUrl ? trimSlash(sources.apiUrl) : `http://${host}:${DEV_API_PORT}`;
  const assetUrl = sources.assetUrl
    ? trimSlash(sources.assetUrl)
    : `http://${host}:${DEV_ASSET_PORT}`;
  return { apiUrl, assetUrl };
}

/** Convierte la URL de un archivo del manifiesto (relativa o absoluta) en absoluta. */
export function absoluteAssetUrl(config: AppConfig, url: string): string {
  if (/^https?:\/\//i.test(url)) return url;
  return `${config.assetUrl}${url.startsWith('/') ? '' : '/'}${url}`;
}
