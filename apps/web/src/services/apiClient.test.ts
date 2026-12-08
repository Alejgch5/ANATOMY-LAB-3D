import { CSRF_GUARD_HEADERS } from '@anatomy-lab/api-client';
import { describe, expect, it, vi } from 'vitest';

import { fetchCurrentUser } from '../features/authentication/api';
import { usePreferencesStore } from '../stores/preferencesStore';
import { useSessionStore } from '../stores/sessionStore';
import { apiError, json, mockApi, sessionFor, testUser, type Handler } from '../test/api';
import { apiClient } from './apiClient';
import { unwrap } from './http';

const ME = 'GET /api/v1/users/me/';
const REFRESH = 'POST /api/v1/auth/refresh/';
const expiredToken = () =>
  apiError(401, 'token_not_valid', 'Given token not valid for any token type');

/** /users/me/ que solo acepta el token indicado. */
function meAcceptingOnly(token: string): Handler {
  return (request) =>
    request.headers.get('Authorization') === `Bearer ${token}` ? json(testUser) : expiredToken();
}

describe('apiClient', () => {
  it('envía el access token y el idioma de la interfaz', async () => {
    const api = mockApi({ [ME]: () => json(testUser) });
    useSessionStore.getState().setSession(sessionFor());
    usePreferencesStore.getState().setLocale('en');

    await expect(fetchCurrentUser()).resolves.toEqual(testUser);

    const [request] = api.calls(ME);
    expect(request?.headers.get('Authorization')).toBe('Bearer access-token-1');
    expect(request?.headers.get('Accept-Language')).toBe('en');
  });

  it('ante un 401 renueva la sesión una vez y repite la petición', async () => {
    const api = mockApi({
      [REFRESH]: () => json(sessionFor(testUser, 'access-token-2')),
      [ME]: meAcceptingOnly('access-token-2'),
    });
    useSessionStore.getState().setSession(sessionFor());

    await expect(fetchCurrentUser()).resolves.toEqual(testUser);

    expect(api.calls(REFRESH)).toHaveLength(1);
    expect(api.calls(ME).map((request) => request.headers.get('Authorization'))).toEqual([
      'Bearer access-token-1',
      'Bearer access-token-2',
    ]);
    expect(useSessionStore.getState().accessToken).toBe('access-token-2');
  });

  it('varias peticiones con el token caducado comparten una sola renovación', async () => {
    let releaseRefresh: () => void = () => undefined;
    const refreshGate = new Promise<void>((resolve) => {
      releaseRefresh = resolve;
    });
    const api = mockApi({
      [REFRESH]: async () => {
        await refreshGate;
        return json(sessionFor(testUser, 'access-token-2'));
      },
      [ME]: meAcceptingOnly('access-token-2'),
    });
    useSessionStore.getState().setSession(sessionFor());

    const pending = Promise.all([fetchCurrentUser(), fetchCurrentUser(), fetchCurrentUser()]);
    await vi.waitFor(() => expect(api.calls(ME)).toHaveLength(3));
    // Margen para que las tres respuestas 401 lleguen al middleware antes de renovar.
    await new Promise((resolve) => setTimeout(resolve, 20));
    releaseRefresh();

    await expect(pending).resolves.toEqual([testUser, testUser, testUser]);
    expect(api.calls(REFRESH)).toHaveLength(1);
    expect(api.calls(ME)).toHaveLength(6);
  });

  it('repite también las peticiones con cuerpo', async () => {
    // Cualquier endpoint sirve para comprobar el reenvío del cuerpo tras renovar.
    const api = mockApi({
      [REFRESH]: () => json(sessionFor(testUser, 'access-token-2')),
      'POST /api/v1/auth/login/': (request) =>
        request.headers.get('Authorization') === 'Bearer access-token-2'
          ? json(sessionFor())
          : expiredToken(),
    });
    useSessionStore.getState().setSession(sessionFor());
    const body = { email: testUser.email, password: 'Ficticia-Segura-2026!' };

    await unwrap(
      apiClient.POST('/api/v1/auth/login/', { body, params: { header: CSRF_GUARD_HEADERS } }),
    );

    const attempts = api.calls('POST /api/v1/auth/login/');
    expect(attempts).toHaveLength(2);
    await expect(attempts[1]?.json()).resolves.toEqual(body);
  });

  it('si no se puede renovar devuelve el 401 original y cierra la sesión', async () => {
    const api = mockApi({ [ME]: expiredToken });
    useSessionStore.getState().setSession(sessionFor());

    await expect(fetchCurrentUser()).rejects.toMatchObject({
      status: 401,
      code: 'token_not_valid',
    });
    expect(api.calls(ME)).toHaveLength(1);
    expect(useSessionStore.getState().status).toBe('anonymous');
  });

  it('sin sesión no envía cabecera Authorization', async () => {
    const api = mockApi({
      [ME]: () =>
        apiError(401, 'not_authenticated', 'Authentication credentials were not provided.'),
    });
    useSessionStore.getState().clearSession();

    await expect(fetchCurrentUser()).rejects.toMatchObject({ status: 401 });
    expect(api.calls(ME)[0]?.headers.has('Authorization')).toBe(false);
  });
});
