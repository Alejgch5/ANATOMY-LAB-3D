import { useSessionStore } from '../stores/session';
import { createHttpClient } from './http';
import { refreshSession } from './session';

/**
 * ``fetch`` con sesión: añade el access token y, ante un 401 (token caducado), renueva la
 * sesión una vez y repite la petición con el token nuevo (como la web, ADR 0004).
 *
 * Va en el ``fetch`` del cliente y no en un middleware ``onResponse``: con Expo, el ``fetch``
 * global es el nativo de ``expo/fetch``, cuyas respuestas no son instancias del ``Response``
 * global, y openapi-fetch rechaza cualquier ``onResponse`` que devuelva una de ellas. Con el
 * middleware, todas las peticiones con sesión fallaban en el dispositivo como si no hubiera
 * conexión.
 */
export async function fetchWithSession(request: Request): Promise<Response> {
  const retry = request.clone();
  const token = useSessionStore.getState().accessToken;
  if (token) request.headers.set('Authorization', `Bearer ${token}`);
  const response = await globalThis.fetch(request);
  if (response.status !== 401) return response;
  const session = await refreshSession().catch(() => null);
  if (!session) return response;
  retry.headers.set('Authorization', `Bearer ${session.access}`);
  return globalThis.fetch(retry);
}

/** Cliente para los endpoints que necesitan sesión (o cuya respuesta depende de ella). */
export const apiClient = createHttpClient(undefined, fetchWithSession);
