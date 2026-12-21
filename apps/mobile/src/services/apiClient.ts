import type { Middleware } from '@anatomy-lab/api-client';

import { useSessionStore } from '../stores/session';
import { createHttpClient } from './http';
import { refreshSession } from './session';

const retryable = new WeakMap<Request, Request>();

/**
 * Añade el access token y, ante un 401 (token caducado), renueva la sesión una vez y repite
 * la petición con el token nuevo (como la web, ADR 0004).
 */
export const authMiddleware: Middleware = {
  onRequest({ request }) {
    const token = useSessionStore.getState().accessToken;
    if (token) request.headers.set('Authorization', `Bearer ${token}`);
    retryable.set(request, request.clone());
    return request;
  },
  async onResponse({ request, response }) {
    if (response.status !== 401) return response;
    const retry = retryable.get(request);
    const session = await refreshSession().catch(() => null);
    if (!session || !retry) return response;
    retry.headers.set('Authorization', `Bearer ${session.access}`);
    return globalThis.fetch(retry);
  },
};

/** Cliente para los endpoints que necesitan sesión. */
export const apiClient = createHttpClient();
apiClient.use(authMiddleware);
