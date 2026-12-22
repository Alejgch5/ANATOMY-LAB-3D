import { ApiError } from '@anatomy-lab/api-client';
import { describe, expect, it, vi } from 'vitest';

import { useSessionStore } from '../stores/sessionStore';
import { apiError, json, mockApi, noContent, sessionFor, testUser } from '../test/api';
import { bootstrapSession, endSession, hasSessionHint, refreshSession } from './session';

const REFRESH = 'POST /api/v1/auth/refresh/';

function storedValues(): string {
  return Array.from({ length: localStorage.length }, (_, index) => {
    const key = localStorage.key(index) ?? '';
    return `${key}=${localStorage.getItem(key) ?? ''}`;
  }).join('\n');
}

describe('refreshSession', () => {
  it('renueva la sesión con la cookie y deja el access token solo en memoria', async () => {
    const api = mockApi({ [REFRESH]: () => json(sessionFor()) });

    await expect(refreshSession()).resolves.toEqual(sessionFor());

    expect(useSessionStore.getState()).toMatchObject({
      status: 'authenticated',
      accessToken: 'access-token-1',
      user: testUser,
    });
    const [request] = api.calls(REFRESH);
    expect(request?.headers.get('X-Requested-With')).toBe('XMLHttpRequest');
    expect(request?.credentials).toBe('include');
    expect(storedValues()).not.toContain('access-token-1');
  });

  it('las llamadas simultáneas comparten una única petición', async () => {
    const api = mockApi({ [REFRESH]: () => json(sessionFor()) });

    const results = await Promise.all([refreshSession(), refreshSession(), refreshSession()]);

    expect(results).toEqual([sessionFor(), sessionFor(), sessionFor()]);
    expect(api.calls(REFRESH)).toHaveLength(1);

    await refreshSession();
    expect(api.calls(REFRESH)).toHaveLength(2);
  });

  it('sin una sesión válida (401) pasa a visitante', async () => {
    mockApi();
    useSessionStore.getState().setSession(sessionFor());

    await expect(refreshSession()).resolves.toBeNull();

    expect(useSessionStore.getState()).toMatchObject({
      status: 'anonymous',
      accessToken: null,
      user: null,
    });
  });

  it('un error de red no cierra la sesión', async () => {
    mockApi({
      [REFRESH]: () => {
        throw new TypeError('Failed to fetch');
      },
    });
    useSessionStore.getState().setSession(sessionFor());

    await expect(refreshSession()).rejects.toMatchObject({ status: 0, code: 'network_error' });
    expect(useSessionStore.getState().status).toBe('authenticated');
  });

  it('usa Web Locks para no renovar a la vez desde varias pestañas', async () => {
    const request = vi.fn((_name: string, task: () => Promise<unknown>) => task());
    Object.defineProperty(navigator, 'locks', { configurable: true, value: { request } });
    try {
      mockApi({ [REFRESH]: () => json(sessionFor()) });
      await refreshSession();
      expect(request).toHaveBeenCalledWith('alab-session-refresh', expect.any(Function));
    } finally {
      Reflect.deleteProperty(navigator, 'locks');
    }
  });
});

describe('bootstrapSession', () => {
  it('recupera la sesión al arrancar la aplicación', async () => {
    mockApi({ [REFRESH]: () => json(sessionFor()) });
    await bootstrapSession();
    expect(useSessionStore.getState().status).toBe('authenticated');
  });

  it.each([
    ['el servidor responde 503', () => apiError(503, 'server_error', 'Service unavailable.')],
    [
      'no hay conexión',
      () => {
        throw new TypeError('Failed to fetch');
      },
    ],
  ])('continúa como visitante si %s', async (_case, handler) => {
    mockApi({ [REFRESH]: handler });
    await bootstrapSession();
    expect(useSessionStore.getState().status).toBe('anonymous');
  });

  it('sin el indicador de sesión no pregunta: una visita anónima no produce un 401', async () => {
    document.cookie = 'alab_has_session=; path=/; max-age=0';
    const api = mockApi({ [REFRESH]: () => json(sessionFor()) });

    await bootstrapSession();

    expect(hasSessionHint()).toBe(false);
    expect(api.fetch).not.toHaveBeenCalled();
    expect(useSessionStore.getState().status).toBe('anonymous');
  });

  it('el indicador se reconoce entre otras cookies', () => {
    document.cookie = 'preferencia=1; path=/';
    expect(hasSessionHint()).toBe(true);
    document.cookie = 'alab_has_session=; path=/; max-age=0';
    expect(hasSessionHint()).toBe(false);
  });

  it('no repite la comprobación si el estado ya se conoce', async () => {
    const api = mockApi();
    useSessionStore.getState().clearSession();
    await bootstrapSession();
    expect(api.fetch).not.toHaveBeenCalled();
  });
});

describe('endSession', () => {
  it('revoca la sesión en el servidor y la cierra en el cliente', async () => {
    const api = mockApi({ 'POST /api/v1/auth/logout/': () => noContent() });
    useSessionStore.getState().setSession(sessionFor());

    await endSession();

    const [request] = api.calls('POST /api/v1/auth/logout/');
    expect(request?.headers.get('X-Requested-With')).toBe('XMLHttpRequest');
    expect(useSessionStore.getState().status).toBe('anonymous');
  });

  it('cierra la sesión local aunque falle la petición', async () => {
    mockApi({
      'POST /api/v1/auth/logout/': () => {
        throw new TypeError('Failed to fetch');
      },
    });
    useSessionStore.getState().setSession(sessionFor());

    await expect(endSession()).rejects.toBeInstanceOf(ApiError);
    expect(useSessionStore.getState().status).toBe('anonymous');
  });
});
