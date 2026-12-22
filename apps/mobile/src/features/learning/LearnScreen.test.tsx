import { ATTEMPT_ID, makeAssessment } from '@anatomy-lab/anatomy-domain/testing';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import LearnScreen from '../../../app/(tabs)/learn';
import { routes } from '../../navigation/routes';
import { usePreferences } from '../../stores/preferences';
import { useSessionStore } from '../../stores/session';
import { mockFetch } from '../../test/fetch';
import { USER } from '../../test/fixtures';
import { makeTour, TOUR_SLUG } from '../../test/learning';
import { ASSET_ID } from '../../test/manifest';
import { fileSystemMock } from '../../test/mocks';
import { installPack } from '../../test/offlinePack';
import { renderWithClient, resetRouter, router } from '../../test/render';
import type * as RenderHelpers from '../../test/render';

jest.mock('expo-router', () => ({
  useRouter: () => jest.requireActual<typeof RenderHelpers>('../../test/render').router,
}));

const ITEMS = '/api/v1/learning/items/';
const CASE = { ...makeTour(), kind: 'CASE' as const, slug: 'ficticio-caso-nervio', step_count: 2 };
const MODEL = {
  id: ASSET_ID,
  title: '[FICTICIO] Modelo de ejemplo',
  type: 'MODEL_3D',
  alt_text: { es: '', en: '' },
  caption: { es: '', en: '' },
  region: null,
  layer: null,
  version: '1.0.0',
  files: [],
  provenance: { code: 'PRV-FIC', license: 'CC BY 4.0', license_url: '', attribution: 'Ficticio' },
  is_fictitious: true,
};

const page = (results: unknown[]) => ({
  count: results.length,
  next: null,
  previous: null,
  results,
});

/** Actividades guiadas o casos según el tipo pedido. */
const items = (request: Request) => {
  const kinds = new URL(request.url).searchParams.getAll('kind');
  const body = page(kinds.includes('CASE') ? [CASE] : [makeTour()]);
  return new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' } });
};

beforeEach(() => {
  fileSystemMock().reset();
  resetRouter();
  usePreferences.setState({ locale: 'es', theme: 'system', quality: 'LOW' });
});

describe('pestaña Aprender', () => {
  it('lista las actividades y, sin sesión, invita a entrar para evaluarse', async () => {
    useSessionStore.setState({ status: 'anonymous', user: null, accessToken: null });
    mockFetch().on('GET', ITEMS, items);

    await renderWithClient(<LearnScreen />);

    await fireEvent.press(await screen.findByTestId(`activity-${TOUR_SLUG}`));
    expect(router.push).toHaveBeenCalledWith(routes.activity('TOUR', TOUR_SLUG));
    expect(
      screen.getByText(/Recorrido guiado · 3 pasos · Introductorio · 5 min/),
    ).toBeOnTheScreen();
    expect(
      screen.getByText('Inicia sesión para hacer evaluaciones, casos y prácticas.'),
    ).toBeOnTheScreen();
    await fireEvent.press(screen.getByText('Iniciar sesión'));
    expect(router.push).toHaveBeenCalledWith('/login');
  });

  it('sin conexión muestra las actividades descargadas', async () => {
    useSessionStore.setState({ status: 'offline', user: USER, accessToken: null });
    installPack(ASSET_ID, [], {}, { activities: [makeTour()] });
    mockFetch().on('GET', ITEMS, new TypeError('Network request failed'));

    await renderWithClient(<LearnScreen />);

    expect(
      await screen.findByText('Sin conexión: se muestran las actividades descargadas.'),
    ).toBeOnTheScreen();
    expect(screen.getByText('Descargada')).toBeOnTheScreen();
    expect(
      screen.getByText('Las evaluaciones necesitan conexión: las corrige el servidor.'),
    ).toBeOnTheScreen();
  });

  it('con sesión empieza evaluaciones, casos y prácticas', async () => {
    useSessionStore.setState({ status: 'authenticated', user: USER, accessToken: 'access' });
    const fetch = mockFetch()
      .on('GET', ITEMS, items)
      .on('GET', '/api/v1/assessments/', { body: page([makeAssessment()]) })
      .on('GET', '/api/v1/anatomy/assets/', { body: page([MODEL]) })
      .on('POST', '/api/v1/assessments/attempts/', { status: 201, body: { id: ATTEMPT_ID } });
    const starts = () =>
      fetch.calls.filter((call) => call.path === '/api/v1/assessments/attempts/');

    await renderWithClient(<LearnScreen />);

    await fireEvent.press(await screen.findByTestId('assessment-spotter-ficticio'));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith(routes.attempt(ATTEMPT_ID)));
    expect(starts()[0]?.body).toEqual({ assessment: 'spotter-ficticio' });

    await fireEvent.press(await screen.findByTestId('case-ficticio-caso-nervio'));
    await waitFor(() => expect(starts()).toHaveLength(2));
    expect(starts()[1]?.body).toEqual({ case: 'ficticio-caso-nervio' });

    // Las preguntas en el modelo necesitan un modelo 3D.
    await fireEvent.press(screen.getByTestId('practice-kind-IDENTIFY_3D'));
    await fireEvent.press(screen.getByTestId('practice-start'));
    expect(
      screen.getByText('Elige un modelo 3D para las preguntas en el modelo.'),
    ).toBeOnTheScreen();
    await fireEvent.press(await screen.findByTestId(`practice-model-${ASSET_ID}`));
    await fireEvent.changeText(screen.getByTestId('practice-count'), '80');
    await fireEvent.press(screen.getByTestId('practice-mode-EXAM'));
    await fireEvent.press(screen.getByTestId('practice-start'));

    await waitFor(() => expect(starts()).toHaveLength(3));
    expect(starts()[2]?.body).toEqual({
      practice: {
        kinds: ['SYSTEM', 'REGION', 'RELATION', 'IDENTIFY_3D'],
        asset: ASSET_ID,
        question_count: 50,
        mode: 'EXAM',
        system_codes: [],
        region_codes: [],
        time_limit_minutes: null,
        station_seconds: null,
        fictitious: false,
      },
    });
  });

  it('marca lo que es Plus y un caso Plus bloqueado no se empieza', async () => {
    useSessionStore.setState({ status: 'authenticated', user: USER, accessToken: 'access' });
    const lockedCase = { ...CASE, access: 'PLUS' as const, locked: true };
    const plusTour = { ...makeTour(), access: 'PLUS' as const, locked: true };
    mockFetch()
      .on('GET', ITEMS, (request: Request) => {
        const kinds = new URL(request.url).searchParams.getAll('kind');
        const body = page(kinds.includes('CASE') ? [lockedCase] : [plusTour]);
        return new Response(JSON.stringify(body), {
          headers: { 'Content-Type': 'application/json' },
        });
      })
      .on('GET', '/api/v1/assessments/', { body: page([]) })
      .on('GET', '/api/v1/anatomy/assets/', { body: page([]) });

    await renderWithClient(<LearnScreen />);

    expect(await screen.findByTestId('case-ficticio-caso-nervio-plus')).toHaveTextContent(
      'Este caso es del plan Plus.',
    );
    expect(screen.queryByTestId('case-ficticio-caso-nervio')).toBeNull();
    expect(screen.getByTestId(`activity-${TOUR_SLUG}`)).toHaveTextContent(/Plus/);
  });

  it('sin tipos de pregunta no empieza la práctica', async () => {
    useSessionStore.setState({ status: 'authenticated', user: USER, accessToken: 'access' });
    mockFetch()
      .on('GET', ITEMS, items)
      .on('GET', '/api/v1/assessments/', { body: page([]) })
      .on('GET', '/api/v1/anatomy/assets/', { body: page([]) });

    await renderWithClient(<LearnScreen />);

    expect(await screen.findByText('No hay evaluaciones publicadas.')).toBeOnTheScreen();
    for (const kind of ['SYSTEM', 'REGION', 'RELATION']) {
      await fireEvent.press(screen.getByTestId(`practice-kind-${kind}`));
    }
    await fireEvent.press(screen.getByTestId('practice-start'));
    expect(screen.getByText('Elige al menos un tipo de pregunta.')).toBeOnTheScreen();
  });
});
