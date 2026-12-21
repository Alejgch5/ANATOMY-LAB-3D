import type { NativeSession, User } from '@anatomy-lab/api-client';
import { create } from 'zustand';

/**
 * - unknown: arrancando (todavía no se ha leído el llavero).
 * - anonymous: sin sesión.
 * - authenticated: con access token vigente en memoria.
 * - offline: hay sesión guardada, pero no se pudo renovar por falta de conexión; se muestra el
 *   contenido descargado y el progreso se guarda en la cola local hasta sincronizar.
 */
export type SessionStatus = 'unknown' | 'anonymous' | 'authenticated' | 'offline';

export interface SessionState {
  status: SessionStatus;
  user: User | null;
  /** Access token: solo en memoria, nunca en disco (ADR 0042). */
  accessToken: string | null;
  setSession: (session: Pick<NativeSession, 'access' | 'user'>) => void;
  setOffline: (user: User) => void;
  clearSession: () => void;
}

export const useSessionStore = create<SessionState>()((set) => ({
  status: 'unknown',
  user: null,
  accessToken: null,
  setSession: (session) =>
    set({ status: 'authenticated', user: session.user, accessToken: session.access }),
  setOffline: (user) => set({ status: 'offline', user, accessToken: null }),
  clearSession: () => set({ status: 'anonymous', user: null, accessToken: null }),
}));
