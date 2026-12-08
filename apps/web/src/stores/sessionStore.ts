import type { AuthSession, User } from '@anatomy-lab/api-client';
import { create } from 'zustand';

/**
 * - unknown: aún no se ha intentado recuperar la sesión (arranque).
 * - authenticated: hay un access token válido en memoria.
 * - anonymous: no hay sesión (visitante).
 */
export type SessionStatus = 'unknown' | 'authenticated' | 'anonymous';

interface SessionState {
  status: SessionStatus;
  /** Access token JWT. Solo en memoria: nunca en localStorage (protección frente a XSS). */
  accessToken: string | null;
  user: User | null;
  setSession: (session: AuthSession) => void;
  clearSession: () => void;
}

export const useSessionStore = create<SessionState>()((set) => ({
  status: 'unknown',
  accessToken: null,
  user: null,
  setSession: ({ access, user }) => set({ status: 'authenticated', accessToken: access, user }),
  clearSession: () => set({ status: 'anonymous', accessToken: null, user: null }),
}));
