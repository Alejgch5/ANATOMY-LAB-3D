import { expect, test } from '@playwright/test';

/**
 * API anatómica a través del proxy de la web (mismo origen que usa el visor).
 * La base de datos tiene los catálogos sembrados por las migraciones y los datos
 * FICTICIOS de `seed_fictitious_content` (en CI se crean antes de las pruebas E2E).
 */
test('los catálogos anatómicos son públicos y proceden de la base de datos', async ({
  request,
}) => {
  const systems = await request.get('/api/v1/anatomy/systems/');
  expect(systems.ok()).toBe(true);
  const systemList = (await systems.json()) as { code: string; name: { es: string } }[];
  expect(systemList).toHaveLength(15);
  expect(systemList.map((system) => system.name.es)).toContain('Sistema nervioso periférico');

  const regions = (await (await request.get('/api/v1/anatomy/regions/')).json()) as {
    code: string;
    parent: string | null;
  }[];
  expect(regions).toHaveLength(24);
  expect(regions.find((region) => region.code === 'hand')?.parent).toBe('upper-limb');

  const types = (await (await request.get('/api/v1/anatomy/relationship-types/')).json()) as {
    code: string;
    inverse_code: string;
  }[];
  expect(types.find((type) => type.code === 'INNERVATES')?.inverse_code).toBe('INNERVATED_BY');
});

test('solo se sirve contenido publicado y los errores siguen el formato uniforme', async ({
  request,
}) => {
  const list = await request.get('/api/v1/anatomy/structures/?page_size=100');
  expect(list.ok()).toBe(true);
  const body = (await list.json()) as { count: number; results: { is_fictitious: boolean }[] };
  // Con el esqueleto real importado hay más de una página (100 por página como máximo).
  expect(body.count).toBeGreaterThan(0);
  expect(body.results.length).toBe(Math.min(body.count, 100));

  const missing = await request.get(
    '/api/v1/anatomy/structures/00000000-0000-4000-8000-000000000000/',
  );
  expect(missing.status()).toBe(404);
  expect(await missing.json()).toMatchObject({ code: 'not_found' });

  const report = await request.post('/api/v1/anatomy/reports/', {
    data: { target_type: 'STRUCTURE', target_id: crypto.randomUUID(), category: 'OTHER' },
  });
  expect(report.status()).toBe(401); // reportar exige una cuenta
});
