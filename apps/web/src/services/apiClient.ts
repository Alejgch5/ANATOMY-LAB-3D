import type { Middleware } from '@anatomy-lab/api-client';

import { useSessionStore } from '../stores/sessionStore';
import { createHttpClient } from './http';
import { refreshSession } from './session';

const retryableRequests = new WeakMap<Request, Request>();

/**
 * Añade el access token y, ante un 401 (token caducado), renueva la sesión una sola
 * vez y repite la petición original con el token nuevo.
 */
const authMiddleware: Middleware = {
  onRequest({ request }) {
    const token = useSessionStore.getState().accessToken;
    if (token) {
      request.headers.set('Authorization', `Bearer ${token}`);
    }
    // Copia previa al envío: el cuerpo de la original se consume al enviarla.
    retryableRequests.set(request, request.clone());
    return request;
  },
  async onResponse({ request, response }) {
    if (response.status !== 401) {
      return response;
    }
    const retry = retryableRequests.get(request);
    const session = await refreshSession().catch(() => null);
    if (!session || !retry) {
      return response;
    }
    retry.headers.set('Authorization', `Bearer ${session.access}`);
    return globalThis.fetch(retry);
  },
};

/** Cliente para endpoints que requieren autenticación. */
export const apiClient = createHttpClient();
apiClient.use(authMiddleware);
