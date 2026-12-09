export const DEFAULT_AUTHENTICATED_PATH = '/app';

// Origen ficticio (dominio reservado .invalid) para resolver rutas relativas.
const INTERNAL_ORIGIN = 'http://anatomy-lab.invalid';

/**
 * Valida el destino tras iniciar sesión (?next=) para evitar redirecciones abiertas.
 * Solo se aceptan rutas internas. Se usa el parser de URL estándar porque aplica las
 * mismas normalizaciones que el navegador (//host, barras invertidas, tabuladores...):
 * si al resolver la ruta cambia el origen, el destino es externo y se descarta.
 * Devuelve la ruta normalizada, que es exactamente la que se ha validado.
 */
export function safeNextPath(next: string | null | undefined): string {
  if (!next?.startsWith('/')) {
    return DEFAULT_AUTHENTICATED_PATH;
  }
  try {
    const url = new URL(next, INTERNAL_ORIGIN);
    if (url.origin !== INTERNAL_ORIGIN) {
      return DEFAULT_AUTHENTICATED_PATH;
    }
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return DEFAULT_AUTHENTICATED_PATH;
  }
}
