import type { SyncEvent } from '@anatomy-lab/api-client';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';

import ActivityScreen from '../../../app/activities/[kind]/[slug]';
import { enqueueProgress, queueStatus } from '../../offline/syncQueue';
import { usePreferences } from '../../stores/preferences';
import { useSessionStore } from '../../stores/session';
import { useSyncStore } from '../../stores/sync';
import { mockFetch } from '../../test/fetch';
import { USER } from '../../test/fixtures';
import { makeProgress, makeTour, MISSING_ID, TOUR_SLUG } from '../../test/learning';
import { ASSET_ID, GLB_LOW, manifest, MUSCLE_ID, NERVE_ID } from '../../test/manifest';
import { fileSystemMock, secureStoreMock } from '../../test/mocks';
import { installPack } from '../../test/offlinePack';
import { renderWithClient, resetRouter, router } from '../../test/render';
import { queryClient } from '../../services/queryClient';
import { storeSession } from '../../services/secureStorage';
import type * as RenderHelpers from '../../test/render';
import { emit, resetWebView, sentCommands, webviewState } from '../../test/webview';
import type * as WebViewHelpers from '../../test/webview';

const mockParams: { kind: string; slug: string; step?: string } = {
  kind: 'TOUR',
  slug: 'ficticio-recorrido-nervio',
};

jest.mock('expo-router', () => ({
  useRouter: () => jest.requireActual<typeof RenderHelpers>('../../test/render').router,
  useLocalSearchParams: () => mockParams,
}));
jest.mock('react-native-webview', () => ({
  WebView: jest.requireActual<typeof WebViewHelpers>('../../test/webview').MockWebView,
}));
jest.mock('../viewer/viewerPage', () => ({
  prepareViewerPage: () =>
    Promise.resolve({
      uri: 'file:///documents/anatomy-lab/viewer-hash.html',
      readAccess: 'file:///documents/anatomy-lab',
    }),
}));

const fs = fileSystemMock();
const ITEM = `/api/v1/learning/tours/${TOUR_SLUG}/`;
const PROGRESS = `/api/v1/progress/activities/tours/${TOUR_SLUG}/`;
const SYNC = '/api/v1/progress/sync/';

/** Responde «aplicado» a cada evento recibido. */
const applyAll = (request: Request) =>
  request.json().then(
    (body: { events: { id: string }[] }) =>
      new Response(
        JSON.stringify({
          results: body.events.map(({ id }) => ({
            id,
            status: 'APPLIED',
            reason: null,
            previous: null,
          })),
        }),
        { headers: { 'Content-Type': 'application/json' } },
      ),
  );

const sentEvents = (calls: { path: string; body: unknown }[]) =>
  calls
    .filter((call) => call.path === SYNC)
    .flatMap((call) => (call.body as { events: SyncEvent[] }).events)
    .map((event) => [event.type, event.position]);

async function loadViewer() {
  await screen.findByTestId('viewer-webview');
  await act(() => {
    emit({ type: 'ready', webgl: true, webgl2: true, quality: 'LOW' });
  });
  await act(() => {
    emit({ type: 'loaded', assetId: ASSET_ID, lod: 'LOW', durationMs: 90 });
  });
}

afterEach(() => {
  queryClient.clear();
});

beforeEach(() => {
  fs.reset();
  secureStoreMock().reset();
  resetWebView();
  resetRouter();
  mockParams.kind = 'TOUR';
  delete mockParams.step;
  usePreferences.setState({ locale: 'es', theme: 'system', quality: 'LOW' });
  useSyncStore.setState({
    pending: 0,
    rejected: [],
    lastSyncAt: null,
    syncing: false,
    failed: false,
  });
  fs.setDownload('http://assets.test/dev-assets/ficticio/low.glb', GLB_LOW);
});

describe('actividad guiada en la app', () => {
  it('sigue donde se dejó, aplica cada paso en el modelo y guarda el progreso', async () => {
    useSessionStore.setState({ status: 'authenticated', user: USER, accessToken: 'access' });
    const fetch = mockFetch()
      .on('GET', ITEM, { body: makeTour() })
      .on('GET', PROGRESS, { body: makeProgress({ status: 'IN_PROGRESS', position: 1 }) })
      .on('GET', `/api/v1/anatomy/assets/${ASSET_ID}/manifest/`, {
        body: manifest({ LOW: fs.sha256(GLB_LOW) }),
      })
      .on('POST', SYNC, applyAll);

    await renderWithClient(<ActivityScreen />);

    // Paso guardado (el segundo): sin título propio, se titula con su estructura.
    expect(await screen.findByText('Paso 2 de 3')).toBeOnTheScreen();
    // Con sesión, la actividad se pide con el token: el servidor decide si es la completa (Plus).
    expect(fetch.calls.find((call) => call.path === ITEM)?.headers.get('Authorization')).toBe(
      'Bearer access',
    );
    expect(screen.getByTestId('step-heading')).toHaveTextContent('[FICTICIO] Músculo de ejemplo');
    expect(screen.getByText('Identifica en este paso')).toBeOnTheScreen();
    await loadViewer();
    expect(sentCommands().at(-1)).toEqual({
      type: 'applyScene',
      scene: { select: [MUSCLE_ID, MISSING_ID] },
    });

    await act(() => {
      emit({ type: 'scene', missing: [MISSING_ID] });
    });
    expect(
      screen.getByText('Algunas estructuras de este paso no están en este modelo.'),
    ).toBeOnTheScreen();

    await fireEvent.press(screen.getByTestId('step-next'));
    expect(screen.getByTestId('step-heading')).toHaveTextContent('[FICTICIO] Final del recorrido');
    expect(sentCommands().at(-1)).toEqual({ type: 'applyScene', scene: { view: 'POSTERIOR' } });
    expect(
      screen.queryByText('Algunas estructuras de este paso no están en este modelo.'),
    ).toBeNull();

    await fireEvent.press(screen.getByTestId('activity-finish'));
    expect(screen.getByText(/Actividad completada/)).toBeOnTheScreen();
    await waitFor(() => expect(queueStatus(USER.id).pending).toBe(0));
    expect(sentEvents(fetch.calls)).toEqual([
      ['STEP', 1],
      ['STEP', 2],
      ['COMPLETE', null],
    ]);
  });

  it('vuelve atrás y no repite la escena ni el progreso de un paso que no cambia', async () => {
    useSessionStore.setState({ status: 'authenticated', user: USER, accessToken: 'access' });
    mockFetch()
      .on('GET', ITEM, { body: makeTour() })
      .on('GET', PROGRESS, { body: makeProgress() })
      .on('GET', `/api/v1/anatomy/assets/${ASSET_ID}/manifest/`, {
        body: manifest({ LOW: fs.sha256(GLB_LOW) }),
      })
      .on('POST', SYNC, applyAll);

    await renderWithClient(<ActivityScreen />);
    expect(await screen.findByText('Paso 1 de 3')).toBeOnTheScreen();
    expect(screen.getByTestId('step-previous')).toBeDisabled();
    await loadViewer();
    expect(sentCommands().filter((command) => command?.type === 'applyScene')).toEqual([
      { type: 'applyScene', scene: { view: 'ANTERIOR', select: [NERVE_ID], focus: [NERVE_ID] } },
    ]);

    await fireEvent.press(screen.getByTestId('step-next'));
    await fireEvent.press(screen.getByTestId('step-previous'));

    expect(screen.getByText('Paso 1 de 3')).toBeOnTheScreen();
    expect(sentCommands().filter((command) => command?.type === 'applyScene')).toHaveLength(3);
    await waitFor(() => expect(queueStatus(USER.id).pending).toBe(0));
  });

  it('una actividad Plus sin el plan muestra la muestra, sin reproductor ni compra', async () => {
    useSessionStore.setState({ status: 'anonymous', user: null, accessToken: null });
    const locked = makeTour({ access: 'PLUS', locked: true, steps: [], objectives: null });
    mockFetch().on('GET', ITEM, { body: locked });

    await renderWithClient(<ActivityScreen />);

    expect(await screen.findByTestId('plus-locked')).toHaveTextContent(
      /es del plan Plus. Sus fichas y su modelo 3D siguen siendo gratuitos/,
    );
    expect(screen.getByText('Plus')).toBeOnTheScreen();
    expect(screen.queryByTestId('viewer-webview')).toBeNull();
    expect(screen.getByText('Estructuras clave (fichas gratuitas)')).toBeOnTheScreen();
    await fireEvent.press(screen.getByText(locked.structures[0]!.name.es));
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/structures/[id]',
      params: { id: locked.structures[0]!.id },
    });
  });

  it('sin sesión se puede seguir, pero no se guarda progreso', async () => {
    useSessionStore.setState({ status: 'anonymous', user: null, accessToken: null });
    const fetch = mockFetch()
      .on('GET', ITEM, { body: makeTour() })
      .on('GET', `/api/v1/anatomy/assets/${ASSET_ID}/manifest/`, {
        body: manifest({ LOW: fs.sha256(GLB_LOW) }),
      });

    await renderWithClient(<ActivityScreen />);

    expect(await screen.findByText('Paso 1 de 3')).toBeOnTheScreen();
    expect(screen.getByText('Inicia sesión para guardar tu progreso.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('step-next'));
    await fireEvent.press(screen.getByTestId('step-next'));
    expect(screen.queryByTestId('activity-finish')).toBeNull();
    expect(fetch.calls.map((call) => call.path)).not.toContain(PROGRESS);
    expect(fetch.calls.map((call) => call.path)).not.toContain(SYNC);
  });

  it('sin conexión usa la actividad descargada y guarda el avance en la cola', async () => {
    useSessionStore.setState({ status: 'offline', user: USER, accessToken: null });
    await storeSession('refresh-guardado', USER);
    installPack(ASSET_ID, [], {}, { activities: [makeTour()] });
    enqueueProgress(USER.id, {
      type: 'STEP',
      kind: 'TOUR',
      slug: TOUR_SLUG,
      version: 1,
      position: 2,
    });
    mockFetch()
      .on('GET', ITEM, new TypeError('Network request failed'))
      .on('POST', '/api/v1/auth/native/refresh/', new TypeError('Network request failed'));

    await renderWithClient(<ActivityScreen />);

    // El último paso visto sin conexión todavía no se ha enviado: se sigue desde ahí.
    expect(await screen.findByText('Paso 3 de 3')).toBeOnTheScreen();
    expect(
      screen.getByText('Sin conexión: tu avance se guarda en el dispositivo y se enviará después.'),
    ).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('activity-finish'));

    await waitFor(() => expect(useSyncStore.getState().failed).toBe(true));
    expect(queueStatus(USER.id).pending).toBe(3);
    expect(screen.getByTestId('pending-sync')).toHaveTextContent('3 avances pendientes de enviar');
  });

  it('sin conexión y sin descarga lo explica', async () => {
    useSessionStore.setState({ status: 'offline', user: USER, accessToken: null });
    mockFetch().on('GET', ITEM, new TypeError('Network request failed'));

    await renderWithClient(<ActivityScreen />);

    expect(await screen.findByText(/Sin conexión/)).toBeOnTheScreen();
  });

  it('una recarga del progreso no desmonta la actividad empezada', async () => {
    useSessionStore.setState({ status: 'authenticated', user: USER, accessToken: 'access' });
    // Sin el progreso guardado (falla), cada sincronización lo vuelve a pedir y la consulta pasa
    // de nuevo a «pendiente». Antes eso desmontaba el reproductor, que al montarse volvía a
    // guardar su paso y a sincronizar: un bucle que lo reiniciaba (visto en el emulador).
    const fetch = mockFetch()
      .on('GET', ITEM, { body: makeTour() })
      // Con retardo, como la red: React llega a pintar el estado «pendiente» de cada recarga.
      .on(
        'GET',
        PROGRESS,
        () =>
          new Promise<Response>((resolve) => {
            setTimeout(() => {
              resolve(new Response(JSON.stringify({ detail: 'Error' }), { status: 500 }));
            }, 20);
          }),
      )
      .on('GET', `/api/v1/anatomy/assets/${ASSET_ID}/manifest/`, {
        body: manifest({ LOW: fs.sha256(GLB_LOW) }),
      })
      .on('POST', SYNC, applyAll);

    // El cliente de la app: es el que invalida la sincronización.
    await renderWithClient(<ActivityScreen />, queryClient);

    expect(await screen.findByText('Paso 1 de 3')).toBeOnTheScreen();
    await loadViewer();
    await fireEvent.press(screen.getByTestId('step-next'));
    await waitFor(() => expect(queueStatus(USER.id).pending).toBe(0));
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)));

    expect(screen.getByText('Paso 2 de 3')).toBeOnTheScreen();
    expect(webviewState.mounts).toBe(1);
    expect(fetch.calls.filter((call) => call.path === PROGRESS).length).toBeGreaterThan(1);
    expect(sentEvents(fetch.calls)).toEqual([
      ['STEP', 0],
      ['STEP', 1],
    ]);
  });

  it('el paso de la dirección manda y cada paso se lleva a la dirección', async () => {
    useSessionStore.setState({ status: 'authenticated', user: USER, accessToken: 'access' });
    mockParams.step = '2';
    mockFetch()
      .on('GET', ITEM, { body: makeTour() })
      .on('GET', PROGRESS, { body: makeProgress({ status: 'IN_PROGRESS', position: 1 }) })
      .on('GET', `/api/v1/anatomy/assets/${ASSET_ID}/manifest/`, {
        body: manifest({ LOW: fs.sha256(GLB_LOW) }),
      })
      .on('POST', SYNC, applyAll);

    await renderWithClient(<ActivityScreen />);

    // Si la pantalla se vuelve a montar (p. ej., tras cerrarse el proceso web), sigue en su paso.
    expect(await screen.findByText('Paso 3 de 3')).toBeOnTheScreen();
    expect(router.setParams).toHaveBeenLastCalledWith({ step: '2' });
    await fireEvent.press(screen.getByTestId('step-previous'));
    expect(router.setParams).toHaveBeenLastCalledWith({ step: '1' });
    await waitFor(() => expect(queueStatus(USER.id).pending).toBe(0));
  });

  it('un tipo sin pasos guiados no es una actividad', async () => {
    mockParams.kind = 'CASE';
    await renderWithClient(<ActivityScreen />);
    expect(screen.getByText('Algo ha fallado. Inténtalo de nuevo.')).toBeOnTheScreen();
  });
});
