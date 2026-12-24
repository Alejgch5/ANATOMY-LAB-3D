import { describe, expect, it } from 'vitest';

import { paginate } from './pagination';

const items = Array.from({ length: 250 }, (_, i) => i);
const page = (query: string, list: readonly number[] = items) =>
  paginate(list, new URL(`http://edicion.local/api/v1/lista/?${query}`));

describe('paginación como la del backend', () => {
  it('20 por defecto y como mucho 100 por página', () => {
    expect(page('')?.results).toHaveLength(20);
    expect(page('page_size=500')?.results).toHaveLength(100);
    expect(page('page_size=0')?.results).toHaveLength(20);
    expect(page('page_size=muchos')?.results).toHaveLength(20);
  });

  it('«last» es la última página y fuera de rango no hay página', () => {
    expect(page('page=last&page_size=100')?.results).toEqual(items.slice(200));
    expect(page('page=0')).toBeNull();
    expect(page('page=14')).toBeNull();
    expect(page('page=dos')).toBeNull();
  });

  it('sin resultados hay una página vacía', () => {
    expect(page('', [])).toEqual({ count: 0, next: null, previous: null, results: [] });
  });

  it('enlaces: parámetros ordenados y la página 1 sin «page»', () => {
    const second = page('search=a b&page=2&kind=X&kind=Y');
    expect(second?.next).toBe('http://edicion.local/api/v1/lista/?kind=X&kind=Y&page=3&search=a+b');
    expect(second?.previous).toBe('http://edicion.local/api/v1/lista/?kind=X&kind=Y&search=a+b');
  });
});
