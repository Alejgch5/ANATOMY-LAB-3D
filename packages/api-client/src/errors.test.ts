import { describe, expect, it } from 'vitest';

import { API_ERROR_CODES, ApiError, networkError, toApiError } from './errors';

describe('toApiError', () => {
  it('conserva el formato uniforme del backend', () => {
    const error = toApiError(400, {
      code: 'validation_error',
      detail: 'Los datos enviados no son válidos.',
      errors: { email: ['Ya existe una cuenta con este correo electrónico.'] },
    });

    expect(error).toBeInstanceOf(ApiError);
    expect(error.status).toBe(400);
    expect(error.code).toBe(API_ERROR_CODES.validation);
    expect(error.message).toBe('Los datos enviados no son válidos.');
    expect(error.fieldError('email')).toBe('Ya existe una cuenta con este correo electrónico.');
    expect(error.fieldError('password')).toBeUndefined();
  });

  it('tolera cuerpos inesperados', () => {
    const error = toApiError(502, '<html>Bad Gateway</html>');

    expect(error.code).toBe(API_ERROR_CODES.unknown);
    expect(error.message).toBe('HTTP 502');
    expect(error.errors).toEqual({});
  });
});

describe('networkError', () => {
  it('usa status 0 y conserva la causa', () => {
    const cause = new TypeError('Failed to fetch');
    const error = networkError(cause);

    expect(error.status).toBe(0);
    expect(error.code).toBe(API_ERROR_CODES.network);
    expect((error as Error & { cause?: unknown }).cause).toBe(cause);
  });
});
