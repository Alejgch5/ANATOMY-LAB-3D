import {
  CSRF_GUARD_HEADERS,
  type AuthSession,
  type LoginRequest,
  type RegisterRequest,
  type User,
} from '@anatomy-lab/api-client';

import { apiClient } from '../../services/apiClient';
import { publicClient, unwrap } from '../../services/http';
import { establishSession } from '../../services/session';

export async function login(credentials: LoginRequest): Promise<AuthSession> {
  const session = await unwrap(
    publicClient.POST('/api/v1/auth/login/', {
      body: credentials,
      params: { header: CSRF_GUARD_HEADERS },
    }),
  );
  establishSession(session);
  return session;
}

export async function register(data: RegisterRequest): Promise<AuthSession> {
  const session = await unwrap(
    publicClient.POST('/api/v1/auth/register/', {
      body: data,
      params: { header: CSRF_GUARD_HEADERS },
    }),
  );
  establishSession(session);
  return session;
}

export function fetchCurrentUser(): Promise<User> {
  return unwrap(apiClient.GET('/api/v1/users/me/'));
}
