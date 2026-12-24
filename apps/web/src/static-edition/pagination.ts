/**
 * Paginación como la del backend (apps.core.pagination.StandardPagination, de Django REST
 * framework): `page` y `page_size` (20 por defecto, 100 como máximo), un 404 «Página
 * inválida» fuera de rango y enlaces `next`/`previous` con los parámetros ordenados.
 */

export interface Page<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 100;

const INTEGER = /^\s*[+-]?\d+\s*$/;

/** _positive_int(strict=True, cutoff=100) de DRF; si no vale, el tamaño por defecto. */
function pageSize(value: string | null): number {
  if (value === null || !INTEGER.test(value)) {
    return DEFAULT_PAGE_SIZE;
  }
  const size = Number(value);
  return size > 0 ? Math.min(size, MAX_PAGE_SIZE) : DEFAULT_PAGE_SIZE;
}

/** URL de otra página: replace_query_param y remove_query_param de DRF. */
function pageLink(url: URL, page: number): string {
  const params = new Map<string, string[]>();
  for (const [key, value] of url.searchParams) {
    params.set(key, [...(params.get(key) ?? []), value]);
  }
  if (page === 1) {
    params.delete('page');
  } else {
    params.set('page', [String(page)]);
  }
  const encode = (text: string) => encodeURIComponent(text).replace(/%20/g, '+');
  const query = [...params.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .flatMap(([key, values]) => values.map((value) => `${encode(key)}=${encode(value)}`))
    .join('&');
  return `${url.origin}${url.pathname}${query ? `?${query}` : ''}`;
}

/** La página pedida de `items`, o null si el número no es válido (el backend responde 404). */
export function paginate<T>(items: readonly T[], url: URL): Page<T> | null {
  const size = pageSize(url.searchParams.get('page_size'));
  // Como Django: al menos una página, aunque no haya resultados.
  const pages = Math.max(1, Math.ceil(items.length / size));
  const requested = url.searchParams.get('page') || '1';
  let page: number;
  if (requested === 'last') {
    page = pages;
  } else if (INTEGER.test(requested)) {
    page = Number(requested);
  } else {
    return null;
  }
  if (page < 1 || page > pages) {
    return null;
  }
  const start = (page - 1) * size;
  return {
    count: items.length,
    next: page < pages ? pageLink(url, page + 1) : null,
    previous: page > 1 ? pageLink(url, page - 1) : null,
    results: items.slice(start, start + size),
  };
}
