import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import {
  ATLAS_IDS,
  atlasRegions,
  atlasSystems,
  makeAsset,
  makeSummary,
  page,
} from '../../test/anatomy';
import { apiError, json, mockApi, type RouteKey } from '../../test/api';
import { currentPath, renderApp } from '../../test/render';

const catalogs = {
  'GET /api/v1/anatomy/systems/': () => json(atlasSystems),
  'GET /api/v1/anatomy/regions/': () => json(atlasRegions),
} satisfies Partial<Record<RouteKey, unknown>>;

describe('inicio del atlas', () => {
  it('explora por sistemas y regiones sin presentar categorías vacías como contenido', async () => {
    mockApi(catalogs);
    renderApp('/atlas');

    expect(await screen.findByRole('heading', { name: 'Atlas anatómico', level: 1 })).toBeVisible();
    expect(document.title).toContain('Atlas anatómico');
    const systems = screen.getByRole('region', { name: 'Explorar por sistemas' });
    expect(await within(systems).findByRole('link', { name: /Sistema muscular/ })).toHaveAttribute(
      'href',
      '/atlas/systems/muscular',
    );
    expect(within(systems).getByText('Estructuras publicadas: 4')).toBeInTheDocument();
    // Sin estructuras publicadas no hay enlace (que exista la categoría no es cobertura).
    expect(within(systems).queryByRole('link', { name: /Sistema linfático/ })).toBeNull();
    expect(within(systems).getByText('Sistema linfático')).toBeInTheDocument();

    const regions = screen.getByRole('region', { name: 'Explorar por regiones' });
    expect(within(regions).getByRole('link', { name: 'Miembro superior' })).toHaveAttribute(
      'href',
      '/atlas/regions/upper-limb',
    );
    expect(within(regions).getByRole('link', { name: 'Brazo' })).toBeInTheDocument();
    expect(within(regions).queryByRole('link', { name: 'Cabeza' })).toBeNull();
    expect(screen.getByText(/no implica cobertura anatómica/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ver los modelos 3D' })).toHaveAttribute(
      'href',
      '/viewer',
    );
  });

  it('informa si no se puede cargar el catálogo', async () => {
    // 4xx: el cliente no reintenta (los 5xx sí, con espera).
    mockApi({
      'GET /api/v1/anatomy/systems/': () => apiError(400, 'bad_request', 'Petición no válida.'),
      'GET /api/v1/anatomy/regions/': () => apiError(400, 'bad_request', 'Petición no válida.'),
    });
    renderApp('/atlas');
    await waitFor(() => expect(screen.getAllByRole('alert')).toHaveLength(2));
  });

  it('la navegación principal enlaza el atlas', async () => {
    mockApi(catalogs);
    const { user, router } = renderApp('/');
    const nav = screen.getByRole('navigation', { name: 'Navegación principal' });
    await user.click(within(nav).getByRole('link', { name: 'Atlas' }));
    expect(currentPath(router)).toBe('/atlas');
  });
});

describe('explorador por sistemas', () => {
  it('lista las estructuras del sistema, filtra por tipo y carga más', async () => {
    const api = mockApi({
      ...catalogs,
      'GET /api/v1/anatomy/structures/': (request) => {
        const params = new URL(request.url).searchParams;
        if (params.get('type') === 'NERVE') return json(page([]));
        if (params.get('page') === '2') return json(page([makeSummary(ATLAS_IDS.muscleB)]));
        return json({
          ...page([makeSummary(ATLAS_IDS.muscle)], 'http://localhost:5173/next'),
          count: 2,
        });
      },
    });
    const { user } = renderApp('/atlas/systems/muscular');

    expect(
      await screen.findByRole('heading', { name: 'Sistema muscular', level: 1 }),
    ).toBeVisible();
    const crumbs = screen.getByRole('navigation', { name: 'Ruta de navegación' });
    expect(within(crumbs).getByRole('link', { name: 'Atlas' })).toHaveAttribute('href', '/atlas');
    expect(within(crumbs).getByText('Sistema muscular')).toHaveAttribute('aria-current', 'page');
    expect(
      await screen.findByRole('link', { name: /\[FICTICIO\] Músculo de ejemplo A/ }),
    ).toHaveAttribute('href', `/atlas/structures/${ATLAS_IDS.muscle}`);
    expect(screen.getByText('Mostrando 1 de 2')).toBeInTheDocument();
    expect(api.calls('GET /api/v1/anatomy/structures/')[0]?.url).toContain('system=muscular');

    await user.click(screen.getByRole('button', { name: 'Cargar más' }));
    expect(await screen.findByText('Mostrando 2 de 2')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Cargar más' })).not.toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText('Tipo de estructura'), 'NERVE');
    expect(
      await screen.findByText('No hay estructuras publicadas con estos criterios.'),
    ).toBeInTheDocument();
  });

  it('un sistema que no existe se explica', async () => {
    mockApi(catalogs);
    renderApp('/atlas/systems/inexistente');
    expect(await screen.findByText('Este sistema no existe.')).toBeInTheDocument();
  });
});

describe('explorador por regiones', () => {
  it('muestra la ruta de regiones, las subregiones, los modelos 3D y las estructuras', async () => {
    const api = mockApi({
      ...catalogs,
      'GET /api/v1/anatomy/assets/': () => json(page([makeAsset()])),
      'GET /api/v1/anatomy/structures/': () => json(page([makeSummary(ATLAS_IDS.nerve)])),
    });
    renderApp('/atlas/regions/upper-limb');

    expect(
      await screen.findByRole('heading', { name: 'Miembro superior', level: 1 }),
    ).toBeVisible();
    const children = screen.getByRole('region', { name: 'Subregiones' });
    expect(within(children).getByRole('link', { name: /Brazo/ })).toHaveAttribute(
      'href',
      '/atlas/regions/arm',
    );
    const models = screen.getByRole('region', { name: 'Modelos 3D de la región' });
    expect(
      await within(models).findByRole('heading', {
        name: '[FICTICIO] Modelo de ejemplo del brazo',
      }),
    ).toBeInTheDocument();
    expect(within(models).getByRole('link', { name: 'Abrir en el visor 3D' })).toHaveAttribute(
      'href',
      `/viewer/${ATLAS_IDS.asset}`,
    );
    expect(api.calls('GET /api/v1/anatomy/assets/')[0]?.url).toContain('region=upper-limb');
    expect(await screen.findByRole('link', { name: /Nervio de ejemplo/ })).toBeInTheDocument();
  });

  it('una subregión enlaza con su región padre en las migas de pan', async () => {
    mockApi({
      ...catalogs,
      'GET /api/v1/anatomy/assets/': () => json(page([])),
      'GET /api/v1/anatomy/structures/': () => json(page([])),
    });
    renderApp('/atlas/regions/arm');
    const crumbs = await screen.findByRole('navigation', { name: 'Ruta de navegación' });
    expect(await within(crumbs).findByRole('link', { name: 'Miembro superior' })).toHaveAttribute(
      'href',
      '/atlas/regions/upper-limb',
    );
    expect(
      await screen.findByText('Esta región todavía no tiene modelos 3D publicados.'),
    ).toBeInTheDocument();
  });

  it('una región que no existe se explica', async () => {
    mockApi(catalogs);
    renderApp('/atlas/regions/inexistente');
    expect(await screen.findByText('Esta región no existe.')).toBeInTheDocument();
  });
});

describe('resultados de búsqueda', () => {
  it('busca la consulta de la dirección y permite cambiarla', async () => {
    const api = mockApi({
      'GET /api/v1/anatomy/structures/': () => json(page([makeSummary(ATLAS_IDS.nerve)])),
    });
    const { user, router } = renderApp('/atlas/search?q=nervio');
    expect(
      await screen.findByRole('heading', { name: 'Resultados para «nervio»' }),
    ).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: /Nervio de ejemplo/ })).toBeInTheDocument();
    expect(api.calls('GET /api/v1/anatomy/structures/')[0]?.url).toContain('search=nervio');

    const field = screen.getByRole('searchbox', { name: 'Buscar en el atlas' });
    await user.clear(field);
    await user.type(field, 'músculo');
    await user.click(screen.getByRole('button', { name: 'Buscar' }));
    expect(currentPath(router)).toBe('/atlas/search?q=m%C3%BAsculo');
    expect(
      await screen.findByRole('heading', { name: 'Resultados para «músculo»' }),
    ).toBeInTheDocument();
  });

  it('explica la longitud mínima y la búsqueda vacía', async () => {
    mockApi();
    const short = renderApp('/atlas/search?q=n');
    expect(await screen.findByText('Escribe al menos 2 caracteres.')).toBeInTheDocument();
    short.unmount();
    renderApp('/atlas/search');
    expect(
      await screen.findByText('Escribe un término para buscar en español, inglés o latín.'),
    ).toBeInTheDocument();
  });
});
