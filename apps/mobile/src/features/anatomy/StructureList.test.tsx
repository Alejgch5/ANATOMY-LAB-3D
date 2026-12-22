import { ATLAS_IDS, makeCard } from '@anatomy-lab/anatomy-domain/testing';
import { fireEvent, screen } from '@testing-library/react-native';

import { forgetLoadedContent } from '../../offline/content';
import { mockFetch } from '../../test/fetch';
import { fileSystemMock } from '../../test/mocks';
import { installPack } from '../../test/offlinePack';
import { renderWithClient, resetRouter, router } from '../../test/render';
import { StructureList } from './StructureList';
import type * as RenderHelpers from '../../test/render';

jest.mock('expo-router', () => ({
  useRouter: () => jest.requireActual<typeof RenderHelpers>('../../test/render').router,
}));

const summary = (id: string, name: string) => ({
  id,
  code: `FIC-${id.slice(-3)}`,
  type: 'MUSCLE',
  layer: null,
  precision_level: 2,
  name: { es: name, en: name, la: '' },
  systems: ['muscular'],
  regions: ['arm'],
  version: 1,
  is_fictitious: true,
});

beforeEach(() => {
  fileSystemMock().reset();
  forgetLoadedContent();
  resetRouter();
});

describe('lista de estructuras', () => {
  it('pagina los resultados de la API y abre la ficha', async () => {
    mockFetch().on('GET', '/api/v1/anatomy/structures/', (request) => {
      const page = new URL(request.url).searchParams.get('page');
      const body =
        page === '1'
          ? {
              count: 2,
              next: 'http://api.test/?page=2',
              previous: null,
              results: [summary(ATLAS_IDS.muscle, '[FICTICIO] Músculo A')],
            }
          : {
              count: 2,
              next: null,
              previous: 'x',
              results: [summary(ATLAS_IDS.muscleB, '[FICTICIO] Músculo B')],
            };
      return new Response(JSON.stringify(body), {
        headers: { 'Content-Type': 'application/json' },
      });
    });

    await renderWithClient(<StructureList filters={{ system: 'muscular' }} />);

    await fireEvent.press(await screen.findByText('[FICTICIO] Músculo A'));
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/structures/[id]',
      params: { id: ATLAS_IDS.muscle },
    });
    await fireEvent.press(screen.getByRole('button', { name: 'Cargar más' }));
    expect(await screen.findByText('[FICTICIO] Músculo B')).toBeOnTheScreen();
  });

  it('sin conexión busca en las fichas descargadas', async () => {
    installPack(ATLAS_IDS.asset, [makeCard(ATLAS_IDS.muscle), makeCard(ATLAS_IDS.nerve)]);
    mockFetch().on('GET', '/api/v1/anatomy/structures/', new TypeError('Network request failed'));

    await renderWithClient(<StructureList filters={{ search: 'nervio' }} />);

    expect(await screen.findByText('[FICTICIO] Nervio de ejemplo')).toBeOnTheScreen();
    expect(screen.queryByText('[FICTICIO] Músculo de ejemplo A')).toBeNull();
    expect(
      screen.getByText('Sin conexión: se busca en los modelos descargados.'),
    ).toBeOnTheScreen();
  });

  it('sin conexión y sin descargas lo explica', async () => {
    mockFetch().on('GET', '/api/v1/anatomy/structures/', new TypeError('Network request failed'));

    await renderWithClient(<StructureList filters={{ region: 'arm' }} />);

    expect(await screen.findByText(/Este contenido no está descargado/)).toBeOnTheScreen();
  });

  it('un error del servidor permite reintentar', async () => {
    mockFetch().on('GET', '/api/v1/anatomy/structures/', {
      status: 500,
      body: { code: 'server_error', detail: 'x' },
    });

    await renderWithClient(<StructureList filters={{}} />);

    expect(await screen.findByRole('button', { name: 'Reintentar' })).toBeOnTheScreen();
  });
});
