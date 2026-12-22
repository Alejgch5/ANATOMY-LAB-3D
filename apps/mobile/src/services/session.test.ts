import { useSessionStore } from '../stores/session';
import { mockFetch } from '../test/fetch';
import { session, USER } from '../test/fixtures';
import { secureStoreMock } from '../test/mocks';
import { apiClient } from './apiClient';
import { unwrap } from './http';
import { readRefreshToken, readStoredUser, storeSession } from './secureStorage';
import { bootstrapSession, establishSession, logout, refreshSession } from './session';

const REFRESH = '/api/v1/auth/native/refresh/';

const __secureStore = secureStoreMock();

beforeEach(() => {
  __secureStore.reset();
  useSessionStore.setState({ status: 'unknown', user: null, accessToken: null });
});

describe('sesión de la app nativa (ADR 0042)', () => {
  it('sin refresh token guardado arranca como visitante', async () => {
    const fetch = mockFetch();

    await bootstrapSession();

    expect(useSessionStore.getState().status).toBe('anonymous');
    expect(fetch.calls).toHaveLength(0);
  });

  it('renueva la sesión guardada y rota el refresh token del llavero', async () => {
    await storeSession('refresh-viejo', USER);
    const fetch = mockFetch().on('POST', REFRESH, { body: session({ refresh: 'refresh-nuevo' }) });

    await bootstrapSession();

    expect(fetch.calls[0]?.body).toEqual({ refresh: 'refresh-viejo' });
    expect(useSessionStore.getState()).toMatchObject({
      status: 'authenticated',
      accessToken: 'access-ficticio',
    });
    expect(await readRefreshToken()).toBe('refresh-nuevo');
    // El access token nunca se guarda en el dispositivo.
    expect(JSON.stringify(__secureStore.snapshot())).not.toContain('access-ficticio');
  });

  it('si el servidor rechaza el refresh token, lo olvida', async () => {
    await storeSession('refresh-revocado', USER);
    mockFetch().on('POST', REFRESH, { status: 401, body: { code: 'token_not_valid' } });

    await bootstrapSession();

    expect(useSessionStore.getState().status).toBe('anonymous');
    expect(await readRefreshToken()).toBeNull();
    expect(await readStoredUser()).toBeNull();
  });

  it('sin conexión conserva la sesión guardada en modo offline', async () => {
    await storeSession('refresh-guardado', USER);
    mockFetch().on('POST', REFRESH, new TypeError('Network request failed'));

    await bootstrapSession();

    expect(useSessionStore.getState()).toMatchObject({ status: 'offline', user: USER });
    expect(await readRefreshToken()).toBe('refresh-guardado');
  });

  it('las renovaciones simultáneas comparten una sola petición', async () => {
    await storeSession('refresh-viejo', USER);
    const fetch = mockFetch().on('POST', REFRESH, { body: session() });

    await Promise.all([refreshSession(), refreshSession(), refreshSession()]);

    expect(fetch.calls).toHaveLength(1);
  });

  it('al cerrar la sesión la revoca en el servidor y la borra del dispositivo', async () => {
    await establishSession(session());
    const fetch = mockFetch().on('POST', '/api/v1/auth/native/logout/', { status: 204 });

    await logout();

    expect(fetch.calls[0]?.body).toEqual({ refresh: 'refresh-ficticio' });
    expect(useSessionStore.getState().status).toBe('anonymous');
    expect(await readRefreshToken()).toBeNull();
  });

  it('sin conexión también cierra la sesión en el dispositivo', async () => {
    await establishSession(session());
    mockFetch().on('POST', '/api/v1/auth/native/logout/', new TypeError('sin red'));

    await logout();

    expect(useSessionStore.getState().status).toBe('anonymous');
    expect(await readRefreshToken()).toBeNull();
  });
});

describe('cliente con sesión', () => {
  it('añade el access token y, ante un 401, renueva y repite la petición', async () => {
    await establishSession(session({ access: 'access-caducado' }));
    const fetch = mockFetch()
      .on('GET', '/api/v1/users/me/', { status: 401, body: { code: 'token_not_valid' } })
      .on('GET', '/api/v1/users/me/', { body: USER })
      .on('POST', REFRESH, { body: session({ access: 'access-nuevo' }) });

    const user = await unwrap(apiClient.GET('/api/v1/users/me/'));

    expect(user.email).toBe(USER.email);
    const authorizations = fetch.calls
      .filter((call) => call.path === '/api/v1/users/me/')
      .map((call) => call.headers.get('Authorization'));
    expect(authorizations).toEqual(['Bearer access-caducado', 'Bearer access-nuevo']);
    expect(
      fetch.calls.find((call) => call.path === '/api/v1/users/me/')?.headers.get('Accept-Language'),
    ).toBe('es');
  });

  it('acepta las respuestas nativas de expo/fetch, que no son instancias de Response', async () => {
    // Con Expo, el fetch global es el de expo/fetch: sus respuestas cumplen la interfaz, pero
    // openapi-fetch rechaza un middleware onResponse que devuelva una de ellas.
    const native = (status: number, body: unknown) => {
      const text = JSON.stringify(body);
      return {
        status,
        ok: status >= 200 && status < 300,
        statusText: '',
        headers: new Headers({ 'Content-Type': 'application/json' }),
        json: () => Promise.resolve(JSON.parse(text) as unknown),
        text: () => Promise.resolve(text),
      } as unknown as Response;
    };
    await establishSession(session({ access: 'access-caducado' }));
    const seen: { path: string; auth: string | null }[] = [];
    globalThis.fetch = jest.fn((input: RequestInfo | URL) => {
      const request = input as Request;
      const path = new URL(request.url).pathname;
      seen.push({ path, auth: request.headers.get('Authorization') });
      if (path === REFRESH)
        return Promise.resolve(native(200, session({ access: 'access-nuevo' })));
      return Promise.resolve(
        request.headers.get('Authorization') === 'Bearer access-nuevo'
          ? native(200, USER)
          : native(401, { code: 'token_not_valid' }),
      );
    }) as typeof fetch;

    const user = await unwrap(apiClient.GET('/api/v1/users/me/'));

    expect(user.email).toBe(USER.email);
    expect(seen.map(({ path, auth }) => `${path} ${auth ?? '-'}`)).toEqual([
      '/api/v1/users/me/ Bearer access-caducado',
      `${REFRESH} -`,
      '/api/v1/users/me/ Bearer access-nuevo',
    ]);
  });

  it('si no puede renovar, devuelve el 401 original', async () => {
    mockFetch().on('GET', '/api/v1/users/me/', {
      status: 401,
      body: { code: 'not_authenticated' },
    });

    await expect(unwrap(apiClient.GET('/api/v1/users/me/'))).rejects.toMatchObject({ status: 401 });
  });
});
