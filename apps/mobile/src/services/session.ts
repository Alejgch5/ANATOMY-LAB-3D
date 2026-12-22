import { ApiError, type NativeSession } from '@anatomy-lab/api-client';

import { useSessionStore } from '../stores/session';
import { ensureOk, publicClient, unwrap } from './http';
import { queryClient } from './queryClient';
import { forgetSession, readRefreshToken, readStoredUser, storeSession } from './secureStorage';

let refreshInFlight: Promise<NativeSession | null> | null = null;

/** El servidor rechazó el refresh token: la sesión ya no existe (caducada o revocada). */
function isRejected(error: unknown): boolean {
  return error instanceof ApiError && [400, 401, 403].includes(error.status);
}

async function requestRefresh(): Promise<NativeSession | null> {
  const refresh = await readRefreshToken();
  if (!refresh) {
    useSessionStore.getState().clearSession();
    return null;
  }
  try {
    const session = await unwrap(
      publicClient.POST('/api/v1/auth/native/refresh/', { body: { refresh } }),
    );
    await storeSession(session.refresh, session.user);
    useSessionStore.getState().setSession(session);
    return session;
  } catch (error) {
    if (isRejected(error)) {
      await forgetSession();
      useSessionStore.getState().clearSession();
      return null;
    }
    throw error;
  }
}

/**
 * Renueva la sesión con el refresh token del llavero. Las llamadas simultáneas comparten una
 * sola petición: con la rotación, dos renovaciones a la vez invalidarían la segunda.
 */
export function refreshSession(): Promise<NativeSession | null> {
  refreshInFlight ??= requestRefresh().finally(() => {
    refreshInFlight = null;
  });
  return refreshInFlight;
}

/** Al arrancar: renueva la sesión guardada; sin conexión, sigue en modo «offline». */
export async function bootstrapSession(): Promise<void> {
  if (useSessionStore.getState().status !== 'unknown') return;
  try {
    await refreshSession();
  } catch {
    const user = await readStoredUser();
    if (user) useSessionStore.getState().setOffline(user);
    else useSessionStore.getState().clearSession();
  }
}

export async function establishSession(session: NativeSession): Promise<void> {
  queryClient.clear();
  await storeSession(session.refresh, session.user);
  useSessionStore.getState().setSession(session);
}

/** Cierra la sesión en el servidor si hay conexión y, en cualquier caso, en el dispositivo. */
export async function logout(): Promise<void> {
  const refresh = await readRefreshToken();
  try {
    if (refresh) {
      await ensureOk(publicClient.POST('/api/v1/auth/native/logout/', { body: { refresh } }));
    }
  } catch {
    // Sin conexión: el token caducará solo; aquí se borra igualmente.
  } finally {
    await forgetSession();
    queryClient.clear();
    useSessionStore.getState().clearSession();
  }
}
