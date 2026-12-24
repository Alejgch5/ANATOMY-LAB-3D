import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { installStaticApi } from './install';

const CATALOGS = {
  plans: { plans: [{ code: 'FREE' }] },
  errors: { es: {}, en: {} },
};

describe('arranque de la edición estática', () => {
  let original: typeof fetch;
  let network: ReturnType<typeof vi.fn<typeof fetch>>;

  beforeEach(() => {
    original = globalThis.fetch;
    network = vi.fn<typeof fetch>((input) => {
      const url = input instanceof Request ? input.url : input instanceof URL ? input.href : input;
      const body = url.endsWith('/datos/catalogos.json') ? JSON.stringify(CATALOGS) : 'modelo';
      return Promise.resolve(new Response(body));
    });
    globalThis.fetch = network;
  });

  afterEach(() => {
    globalThis.fetch = original;
  });

  it('las peticiones a /api/v1 las responde con ./datos/; el resto sigue por la red', async () => {
    installStaticApi();

    const plans = await fetch('/api/v1/billing/plans/');
    expect(await plans.json()).toEqual(CATALOGS.plans);
    // Los datos se leen junto a la página, con el fetch original.
    const first = network.mock.calls[0]?.[0];
    expect(first).toBeInstanceOf(URL);
    expect(first instanceof URL && first.href).toBe('http://localhost:5173/datos/catalogos.json');

    const model = await fetch('modelos/esqueleto.glb');
    expect(await model.text()).toBe('modelo');
    expect(network).toHaveBeenLastCalledWith('modelos/esqueleto.glb', undefined);
  });

  it('una escritura no sale a la red: contesta que hace falta el servidor', async () => {
    installStaticApi();
    const response = await fetch(
      new Request('http://localhost:5173/api/v1/auth/login/', { method: 'POST', body: '{}' }),
    );
    expect(response.status).toBe(503);
    expect(network).not.toHaveBeenCalled();
  });
});
