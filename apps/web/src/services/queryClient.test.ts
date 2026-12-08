import { ApiError, networkError } from '@anatomy-lab/api-client';
import { describe, expect, it } from 'vitest';

import { createQueryClient } from './queryClient';

type RetryFn = (failureCount: number, error: unknown) => boolean;

describe('createQueryClient', () => {
  const retry = createQueryClient().getDefaultOptions().queries?.retry as RetryFn;

  it('no reintenta los errores del cliente (4xx)', () => {
    expect(retry(0, new ApiError(401, 'not_authenticated', 'x'))).toBe(false);
    expect(retry(0, new ApiError(404, 'not_found', 'x'))).toBe(false);
  });

  it('reintenta como máximo dos veces los errores de red y del servidor', () => {
    expect(retry(0, networkError(new TypeError('Failed to fetch')))).toBe(true);
    expect(retry(1, new ApiError(503, 'server_error', 'x'))).toBe(true);
    expect(retry(2, new ApiError(503, 'server_error', 'x'))).toBe(false);
  });
});
