import { ApiError } from '@anatomy-lab/api-client';

import type { Translate } from '../i18n';

/** Mensaje legible para cualquier error. Los 4xx usan el mensaje localizado del backend. */
export function describeError(error: unknown, t: Translate): string {
  if (error instanceof ApiError) {
    if (error.status === 0) {
      return t('errors.network');
    }
    if (error.status >= 500) {
      return t('errors.server');
    }
    return error.message || t('errors.unexpected');
  }
  return t('errors.unexpected');
}

/** Primer error de validación del backend para un campo concreto. */
export function apiFieldError(error: unknown, field: string): string | undefined {
  return error instanceof ApiError ? error.fieldError(field) : undefined;
}
