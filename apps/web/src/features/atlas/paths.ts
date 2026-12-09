/** Rutas del atlas y del visor 3D (un único sitio para construir enlaces). */

/** Parámetro del visor que preselecciona una estructura (en español, como «calidad»). */
export const STRUCTURE_PARAM = 'estructura';

/** Parámetro de la consulta en la página de resultados de búsqueda. */
export const QUERY_PARAM = 'q';

export const atlasPaths = {
  home: '/atlas',
  search: (query: string) => `/atlas/search?${QUERY_PARAM}=${encodeURIComponent(query.trim())}`,
  system: (code: string) => `/atlas/systems/${encodeURIComponent(code)}`,
  region: (code: string) => `/atlas/regions/${encodeURIComponent(code)}`,
  structure: (id: string) => `/atlas/structures/${id}`,
};

/** Visor 3D de un activo; con ``structureId``, la estructura aparece seleccionada. */
export function viewerPath(assetId: string, structureId?: string): string {
  return structureId
    ? `/viewer/${assetId}?${STRUCTURE_PARAM}=${encodeURIComponent(structureId)}`
    : `/viewer/${assetId}`;
}
