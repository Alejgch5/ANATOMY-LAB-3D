import type { LoginRequest, RegisterRequest } from '@anatomy-lab/api-client';
import { useMutation, useQuery } from '@tanstack/react-query';

import { endSession } from '../../services/session';
import { useSessionStore } from '../../stores/sessionStore';
import { fetchCurrentUser, login, register } from './api';

export const currentUserQueryKey = ['users', 'me'] as const;

export function useSession() {
  const status = useSessionStore((state) => state.status);
  const user = useSessionStore((state) => state.user);
  return { status, user, isAuthenticated: status === 'authenticated' };
}

export function useLogin() {
  return useMutation({ mutationFn: (credentials: LoginRequest) => login(credentials) });
}

export function useRegister() {
  return useMutation({ mutationFn: (data: RegisterRequest) => register(data) });
}

export function useLogout() {
  return useMutation({ mutationFn: endSession });
}

/** Datos actualizados del usuario autenticado (GET /api/v1/users/me/). */
export function useCurrentUser() {
  const isAuthenticated = useSessionStore((state) => state.status === 'authenticated');
  return useQuery({
    queryKey: currentUserQueryKey,
    queryFn: fetchCurrentUser,
    enabled: isAuthenticated,
  });
}
