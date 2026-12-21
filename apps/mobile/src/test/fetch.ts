/**
 * fetch simulado para las pruebas: responde según el método y la ruta de la API. Cada
 * respuesta puede ser un valor (JSON con estado 200), una función o un error de red.
 */
type Reply =
  | { status?: number; body?: unknown; headers?: Record<string, string> }
  | ((request: Request) => Promise<Response> | Response);

export interface FetchMock {
  calls: { method: string; path: string; body: unknown; headers: Headers }[];
  on(method: string, path: string, reply: Reply | Error): FetchMock;
}

export function mockFetch(): FetchMock {
  const routes = new Map<string, (Reply | Error)[]>();
  const mock: FetchMock = {
    calls: [],
    on(method, path, reply) {
      const key = `${method} ${path}`;
      routes.set(key, [...(routes.get(key) ?? []), reply]);
      return mock;
    },
  };
  globalThis.fetch = jest.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = input instanceof Request ? input : new Request(String(input), init);
    const url = new URL(request.url);
    const text = await request.clone().text();
    mock.calls.push({
      method: request.method,
      path: url.pathname + url.search,
      body: text ? (JSON.parse(text) as unknown) : undefined,
      headers: request.headers,
    });
    const key = `${request.method} ${url.pathname}`;
    const queue = routes.get(key) ?? routes.get(`${request.method} ${url.pathname + url.search}`);
    const reply = queue && queue.length > 1 ? queue.shift() : queue?.[0];
    if (!reply) return new Response(JSON.stringify({ detail: 'No encontrado' }), { status: 404 });
    if (reply instanceof Error) throw reply;
    if (typeof reply === 'function') return reply(request);
    return new Response(reply.body === undefined ? null : JSON.stringify(reply.body), {
      status: reply.status ?? 200,
      headers: { 'Content-Type': 'application/json', ...reply.headers },
    });
  }) as typeof fetch;
  return mock;
}
