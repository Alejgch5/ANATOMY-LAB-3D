/**
 * Simulación de la API para pruebas del frontend. Sustituye `fetch` por un doble que
 * responde según "MÉTODO /ruta/". Los datos son ficticios y solo sirven para pruebas.
 */
import type { AuthSession, Health, User } from '@anatomy-lab/api-client';
import { vi } from 'vitest';

export type Handler = (request: Request) => Response | Promise<Response>;
export type RouteKey = `${'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'} /api/${string}`;

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

export function noContent(): Response {
  return new Response(null, { status: 204 });
}

export function apiError(
  status: number,
  code: string,
  detail: string,
  errors?: Record<string, string[]>,
): Response {
  return json(errors ? { code, detail, errors } : { code, detail }, status);
}

export const testUser: User = {
  id: '00000000-0000-4000-8000-000000000001',
  email: 'estudiante.ficticia@example.com',
  email_verified: true,
  email_verification_required: false,
  first_name: 'Ana',
  last_name: 'Ficticia',
  roles: ['STUDENT'],
  date_joined: '2026-01-15T10:00:00Z',
};

export function sessionFor(user: User = testUser, access = 'access-token-1'): AuthSession {
  return { access, access_expires_in: 600, user };
}

export function healthReport(overrides: Partial<Health> = {}): Health {
  return {
    status: 'ok',
    service: 'anatomy-lab-3d-api',
    version: '0.1.0',
    timestamp: '2026-12-08T10:00:00Z',
    checks: {
      database: { status: 'ok', latency_ms: 1.2 },
      cache: { status: 'ok', latency_ms: 0.4 },
    },
    ...overrides,
  };
}

export const notAuthenticated = (): Response =>
  apiError(401, 'not_authenticated', 'There is no active session.');

/** Respuestas por defecto: API sana y visitante sin sesión. */
const defaultHandlers: Partial<Record<RouteKey, Handler>> = {
  'GET /api/v1/health/': () => json(healthReport()),
  'POST /api/v1/auth/refresh/': notAuthenticated,
};

export interface MockedApi {
  fetch: ReturnType<typeof vi.fn<typeof fetch>>;
  /** Peticiones recibidas (copias, con el cuerpo aún legible). */
  requests: Request[];
  /** Peticiones recibidas para una ruta concreta. */
  calls: (key: RouteKey) => Request[];
  /** Sustituye o añade una respuesta. */
  on: (key: RouteKey, handler: Handler) => void;
}

/**
 * Sustituye `fetch`. Una petición sin respuesta definida falla como un error de red
 * y queda registrada, para que la prueba lo detecte.
 */
export function mockApi(handlers: Partial<Record<RouteKey, Handler>> = {}): MockedApi {
  const table: Partial<Record<RouteKey, Handler>> = { ...defaultHandlers, ...handlers };
  const requests: Request[] = [];
  const keyOf = (request: Request): RouteKey =>
    `${request.method} ${new URL(request.url).pathname}` as RouteKey;

  const fetchMock = vi.fn<typeof fetch>(async (input, init) => {
    const request = input instanceof Request ? input : new Request(input, init);
    requests.push(request.clone());
    const handler = table[keyOf(request)];
    if (!handler) {
      throw new TypeError(`Petición no simulada: ${keyOf(request)}`);
    }
    return handler(request);
  });
  vi.stubGlobal('fetch', fetchMock);

  return {
    fetch: fetchMock,
    requests,
    calls: (key) => requests.filter((request) => keyOf(request) === key),
    on: (key, handler) => {
      table[key] = handler;
    },
  };
}
