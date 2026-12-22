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

// --- Correo y contraseña (Fase 5, ADR 0028) -------------------------------------------------

/** Pide el enlace de restablecimiento. La respuesta no revela si la cuenta existe. */
export async function requestPasswordReset(email: string): Promise<void> {
  await unwrap(publicClient.POST('/api/v1/auth/password/reset/', { body: { email } }));
}

export async function confirmPasswordReset(token: string, password: string): Promise<void> {
  await unwrap(
    publicClient.POST('/api/v1/auth/password/reset/confirm/', { body: { token, password } }),
  );
}

export async function verifyEmail(token: string): Promise<boolean> {
  const result = await unwrap(publicClient.POST('/api/v1/auth/email/verify/', { body: { token } }));
  return result.email_verified;
}

/** Reenvía el enlace de verificación a la cuenta con sesión. */
export async function resendVerification(): Promise<void> {
  await unwrap(apiClient.POST('/api/v1/auth/email/verification/'));
}
