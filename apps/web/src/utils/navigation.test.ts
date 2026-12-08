import { describe, expect, it } from 'vitest';

import { DEFAULT_AUTHENTICATED_PATH, safeNextPath } from './navigation';

describe('safeNextPath', () => {
  it.each([
    ['/status', '/status'],
    ['/app?tab=cuenta#roles', '/app?tab=cuenta#roles'],
    ['/a/../status', '/status'],
  ])('acepta la ruta interna %j', (next, expected) => {
    expect(safeNextPath(next)).toBe(expected);
  });

  it.each([
    null,
    undefined,
    '',
    'status',
    'https://externo.example',
    '//externo.example',
    '/\\externo.example',
    '\\\\externo.example',
    '/\t/externo.example',
    '/\n/externo.example',
    'javascript:alert(1)',
  ])('descarta el destino no seguro %j', (next) => {
    expect(safeNextPath(next)).toBe(DEFAULT_AUTHENTICATED_PATH);
  });
});
