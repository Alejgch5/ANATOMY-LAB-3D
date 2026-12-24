import { ApiError, CSRF_GUARD_HEADERS, type AuthSession } from '@anatomy-lab/api-client';

import { useSessionStore } from '../stores/sessionStore';
import { ensureOk, publicClient, unwrap } from './http';
import { queryClient } from './queryClient';
import { STATIC_EDITION } from '../static-edition/flag';

const REFRESH_LOCK = 'alab-session-refresh';
let refreshInFlight: Promise<AuthSession | null> | null = null;

/**
 * Ejecuta la tarea con exclusión mutua entre pestañas (Web Locks API). Si dos pestañas
 * renuevan a la vez, la segunda espera y usa la cookie ya rotada por la primera.
 */
function runExclusive<T>(task: () => Promise<T>): Promise<T> {
  const locks = typeof navigator === 'undefined' ? undefined : navigator.locks;
  return locks ? locks.request(REFRESH_LOCK, task) : task();
}

async function requestRefresh(): Promise<AuthSession | null> {
  try {
    const session = await unwrap(
      publicClient.POST('/api/v1/auth/refresh/', { params: { header: CSRF_GUARD_HEADERS } }),
    );
    useSessionStore.getState().setSession(session);
    return session;
  } catch (error) {
    if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
      useSessionStore.getState().clearSession();
      return null;
    }
    throw error;
  }
}

/**
 * Renueva la sesión con la cookie httpOnly del refresh token. Las llamadas
 * simultáneas comparten una única petición. Devuelve null si no hay sesión.
 */
export function refreshSession(): Promise<AuthSession | null> {
  refreshInFlight ??= runExclusive(requestRefresh).finally(() => {
    refreshInFlight = null;
  });
  return refreshInFlight;
}

/**
 * Indicador sin secreto que el backend pone junto a la cookie del refresh token (que la web no
 * puede leer): si no está, no hay sesión que renovar.
 */
const SESSION_HINT = 'alab_has_session=1';

export function hasSessionHint(): boolean {
  // La edición estática no tiene sesiones (ni puede leer cookies dentro de un marco aislado).
  if (STATIC_EDITION) {
    return false;
  }
  return document.cookie.split(';').some((cookie) => cookie.trim() === SESSION_HINT);
}

/** Recupera la sesión al arrancar la aplicación (p. ej., tras recargar la página). */
export async function bootstrapSession(): Promise<void> {
  if (useSessionStore.getState().status !== 'unknown') {
    return;
  }
  // Sin sesión no se pregunta: una visita anónima no produce un 401 en la consola ni en los
  // registros del servidor (ADR 0053).
  if (!hasSessionHint()) {
    useSessionStore.getState().clearSession();
    return;
  }
  try {
    await refreshSession();
  } catch {
    // Servidor no disponible: se continúa como visitante; la página de estado lo mostrará.
    useSessionStore.getState().clearSession();
  }
}

export function establishSession(session: AuthSession): void {
  queryClient.clear();
  useSessionStore.getState().setSession(session);
}

/** Cierra la sesión en el servidor (revoca el refresh token) y en el cliente. */
export async function endSession(): Promise<void> {
  try {
    await ensureOk(
      publicClient.POST('/api/v1/auth/logout/', { params: { header: CSRF_GUARD_HEADERS } }),
    );
  } finally {
    useSessionStore.getState().clearSession();
    queryClient.clear();
  }
}
