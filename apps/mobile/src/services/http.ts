import {
  type ApiClient,
  createApiClient,
  type Middleware,
  networkError,
  toApiError,
} from '@anatomy-lab/api-client';

import { usePreferences } from '../stores/preferences';
import { appConfig } from './appConfig';

const localeMiddleware: Middleware = {
  onRequest({ request }) {
    // Los mensajes del backend llegan en el idioma de la interfaz.
    request.headers.set('Accept-Language', usePreferences.getState().locale);
    return request;
  },
};

/**
 * Cliente tipado contra la API. ``fetch`` se resuelve en cada llamada (se simula en pruebas);
 * ``send`` lo sustituye, p. ej., para añadir la sesión (``apiClient``).
 */
export function createHttpClient(
  baseUrl = appConfig().apiUrl,
  send?: (request: Request) => Promise<Response>,
): ApiClient {
  const client = createApiClient({
    baseUrl,
    fetch: (request: Request) => (send ? send(request) : globalThis.fetch(request)),
  });
  client.use(localeMiddleware);
  return client;
}

/** Cliente sin autenticación: contenido público y endpoints de sesión. */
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
  if (!result.response.ok) throw toApiError(result.response.status, result.error);
}
