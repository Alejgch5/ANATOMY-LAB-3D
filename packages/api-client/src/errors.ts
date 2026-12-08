import type { components } from './generated/schema';

export type ApiErrorBody = components['schemas']['ErrorResponse'];

/** Códigos de error que el cliente puede tratar de forma específica. */
export const API_ERROR_CODES = {
  validation: 'validation_error',
  invalidCredentials: 'invalid_credentials',
  notAuthenticated: 'not_authenticated',
  tokenNotValid: 'token_not_valid',
  permissionDenied: 'permission_denied',
  notFound: 'not_found',
  throttled: 'throttled',
  network: 'network_error',
  unknown: 'unknown_error',
} as const;

/**
 * Error de la API con el formato uniforme del backend: {code, detail, errors?}.
 * `status` es 0 cuando la petición no llegó al servidor (error de red).
 */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly errors: Record<string, string[]>;

  constructor(status: number, code: string, detail: string, errors: Record<string, string[]> = {}) {
    super(detail);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.errors = errors;
  }

  /** Primer mensaje de error de un campo concreto, si existe. */
  fieldError(field: string): string | undefined {
    return this.errors[field]?.[0];
  }
}

function isErrorBody(value: unknown): value is ApiErrorBody {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as { code?: unknown }).code === 'string' &&
    typeof (value as { detail?: unknown }).detail === 'string'
  );
}

/** Convierte una respuesta de error (cuerpo desconocido) en un ApiError. */
export function toApiError(status: number, body: unknown): ApiError {
  if (isErrorBody(body)) {
    return new ApiError(status, body.code, body.detail, body.errors ?? {});
  }
  return new ApiError(status, API_ERROR_CODES.unknown, `HTTP ${status}`);
}

/** Error de red: la petición no obtuvo respuesta del servidor. */
export function networkError(cause: unknown): ApiError {
  const error = new ApiError(0, API_ERROR_CODES.network, 'Network error');
  (error as Error & { cause?: unknown }).cause = cause;
  return error;
}
