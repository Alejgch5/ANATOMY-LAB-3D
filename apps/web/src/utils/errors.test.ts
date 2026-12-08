import { ApiError, networkError } from '@anatomy-lab/api-client';
import { describe, expect, it } from 'vitest';

import { translate, type Translate } from '../i18n';
import { apiFieldError, describeError } from './errors';

const t: Translate = (key, values) => translate('es', key, values);

describe('describeError', () => {
  it('explica los errores de red', () => {
    expect(describeError(networkError(new TypeError('Failed to fetch')), t)).toBe(
      t('errors.network'),
    );
  });

  it('no muestra detalles internos de los errores 5xx', () => {
    expect(describeError(new ApiError(500, 'server_error', 'Traceback...'), t)).toBe(
      t('errors.server'),
    );
  });

  it('usa el mensaje localizado del backend en los 4xx', () => {
    const error = new ApiError(
      401,
      'invalid_credentials',
      'Correo electrónico o contraseña incorrectos.',
    );
    expect(describeError(error, t)).toBe('Correo electrónico o contraseña incorrectos.');
  });

  it('tiene un mensaje genérico para errores desconocidos', () => {
    expect(describeError(new Error('x'), t)).toBe(t('errors.unexpected'));
    expect(describeError(new ApiError(400, 'bad_request', ''), t)).toBe(t('errors.unexpected'));
  });
});

describe('apiFieldError', () => {
  it('devuelve el primer error del campo', () => {
    const error = new ApiError(400, 'validation_error', 'Datos no válidos.', {
      email: ['Primero.', 'Segundo.'],
    });
    expect(apiFieldError(error, 'email')).toBe('Primero.');
    expect(apiFieldError(error, 'password')).toBeUndefined();
    expect(apiFieldError(new Error('x'), 'email')).toBeUndefined();
  });
});
