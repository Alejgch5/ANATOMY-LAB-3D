/**
 * @anatomy-lab/api-client: contrato tipado de la API de ANATOMY LAB 3D.
 *
 * Los tipos de `./generated/schema` se generan desde el esquema OpenAPI que
 * exporta el backend (openapi/schema.yaml). No editar a mano: ejecutar
 * `pnpm api:generate` (ver docs/API_SPECIFICATION.md).
 */
import createClient, { type ClientOptions } from 'openapi-fetch';

import type { components, paths } from './generated/schema';

export type { Middleware } from 'openapi-fetch';
export type { components, paths } from './generated/schema';
export { API_ERROR_CODES, ApiError, networkError, toApiError } from './errors';
export type { ApiErrorBody } from './errors';

type Schemas = components['schemas'];
export type User = Schemas['User'];
export type RoleCode = Schemas['RoleCodeEnum'];
export type AuthSession = Schemas['AuthSession'];
export type LoginRequest = Schemas['LoginRequest'];
export type RegisterRequest = Schemas['RegisterRequest'];
export type Health = Schemas['Health'];
export type HealthCheck = Schemas['CheckResult'];

/** Cabecera anti-CSRF obligatoria en los endpoints de /api/v1/auth/. */
export const CSRF_GUARD_HEADERS = { 'X-Requested-With': 'XMLHttpRequest' } as const;

export type ApiClient = ReturnType<typeof createClient<paths>>;

/** Crea un cliente HTTP tipado. `baseUrl` es el origen del backend ('' = mismo origen). */
export function createApiClient(options: ClientOptions = {}): ApiClient {
  return createClient<paths>(options);
}
