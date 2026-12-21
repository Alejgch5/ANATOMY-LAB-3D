/** Rutas de la app (expo-router): en un solo sitio para no repetir cadenas. */
export const routes = {
  atlas: '/' as const,
  structure: (id: string) => ({ pathname: '/structures/[id]' as const, params: { id } }),
  system: (code: string) => ({ pathname: '/systems/[code]' as const, params: { code } }),
  region: (code: string) => ({ pathname: '/regions/[code]' as const, params: { code } }),
  viewer: (assetId: string, select?: string) => ({
    pathname: '/viewer/[assetId]' as const,
    params: select ? { assetId, select } : { assetId },
  }),
  activity: (kind: string, slug: string) => ({
    pathname: '/activities/[kind]/[slug]' as const,
    params: { kind, slug },
  }),
  attempt: (id: string) => ({ pathname: '/attempts/[id]' as const, params: { id } }),
  login: '/login' as const,
  register: '/register' as const,
  downloads: '/downloads' as const,
  credits: '/credits' as const,
};
