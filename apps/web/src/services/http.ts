import {
  createApiClient,
  networkError,
  toApiError,
  type ApiClient,
  type Middleware,
} from '@anatomy-lab/api-client';

import { getLocale } from '../stores/preferencesStore';

/**
 * Origen del backend. Vacío = mismo origen (recomendado: en desarrollo, el proxy de
 * Vite reenvía /api; en producción, el proxy inverso). Las rutas ya incluyen /api/v1.
 */
export const API_BASE_URL: string = import.meta.env.VITE_API_BASE_URL ?? '';

const localeMiddleware: Middleware = {
  onRequest({ request }) {
    // Los mensajes del backend llegan en el idioma de la interfaz.
    request.headers.set('Accept-Language', getLocale());
    return request;
  },
};

/** Crea un cliente tipado. `fetch` se resuelve en cada llamada (permite simularlo en pruebas). */
export function createHttpClient(): ApiClient {
  const client = createApiClient({
    baseUrl: API_BASE_URL,
    credentials: 'include',
    fetch: (request: Request) => globalThis.fetch(request),
  });
  client.use(localeMiddleware);
  return client;
}

/** Cliente sin autenticación: salud del sistema y endpoints de /auth/. */
export const publicClient = createHttpClient();

interface FetchResult {
  data?: unknown;
  error?: unknown;
  response: Response;
}

/** Devuelve los datos de una respuesta correcta o lanza un ApiError. */
export async function unwrap<R extends FetchResult>(
  request: Promise<R>,
): Promise<NonNullable<R['data']>> {
  let result: R;
  try {
    result = await request;
  } catch (cause) {
    throw networkError(cause);
  }
  if (!result.response.ok || result.error !== undefined) {
    throw toApiError(result.response.status, result.error);
  }
  return result.data as NonNullable<R['data']>;
}

/** Igual que unwrap, para respuestas sin cuerpo (204). */
export async function ensureOk(request: Promise<FetchResult>): Promise<void> {
  let result: FetchResult;
  try {
    result = await request;
  } catch (cause) {
    throw networkError(cause);
  }
  if (!result.response.ok) {
    throw toApiError(result.response.status, result.error);
  }
}
