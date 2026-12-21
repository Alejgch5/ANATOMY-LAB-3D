import { enqueueProgress, type ProgressInput, queueStatus } from '../offline/syncQueue';
import { useSessionStore } from '../stores/session';
import { useSyncStore } from '../stores/sync';
import { mockFetch } from '../test/fetch';
import { session, USER } from '../test/fixtures';
import { fileSystemMock, secureStoreMock } from '../test/mocks';
import { queryClient } from './queryClient';
import { storeSession } from './secureStorage';
import {
  recordProgress,
  refreshSyncStatus,
  resumeSync,
  sendProgressBatch,
  SessionChangedError,
  syncProgress,
} from './sync';

const SYNC = '/api/v1/progress/sync/';
const REFRESH = '/api/v1/auth/native/refresh/';
const OTHER = { ...USER, id: '90000000-0000-4000-8000-000000000002' };
const step: ProgressInput = {
  type: 'STEP',
  kind: 'LESSON',
  slug: 'leccion-ficticia',
  version: 1,
  position: 0,
};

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

beforeEach(() => {
  fileSystemMock().reset();
  secureStoreMock().reset();
  useSessionStore.setState({ status: 'authenticated', user: USER, accessToken: 'access-ficticio' });
  useSyncStore.setState({
    pending: 0,
    rejected: [],
    lastSyncAt: null,
    syncing: false,
    failed: false,
  });
});

describe('envío de un lote', () => {
  it('usa el token de la sesión del dueño de la cola', async () => {
    const fetch = mockFetch().on('POST', SYNC, applyAll);
    const event = enqueueProgress(USER.id, step);

    const results = await sendProgressBatch(USER.id, [event]);

    expect(results).toEqual([{ id: event.id, status: 'APPLIED', reason: null, previous: null }]);
    expect(fetch.calls[0]?.headers.get('Authorization')).toBe('Bearer access-ficticio');
    expect(fetch.calls[0]?.body).toEqual({ events: [event] });
  });

  it('con el token caducado renueva la sesión y reintenta', async () => {
    await storeSession('refresh-guardado', USER);
    const fetch = mockFetch()
      .on('POST', SYNC, { status: 401, body: { code: 'token_not_valid', detail: 'Caducado' } })
      .on('POST', SYNC, applyAll)
      .on('POST', REFRESH, { body: session({ access: 'access-nuevo' }) });
    const event = enqueueProgress(USER.id, step);

    await sendProgressBatch(USER.id, [event]);

    expect(fetch.calls.map((call) => call.path)).toEqual([SYNC, REFRESH, SYNC]);
    expect(fetch.calls[2]?.headers.get('Authorization')).toBe('Bearer access-nuevo');
  });

  it('nunca envía la cola de un usuario con la sesión de otro', async () => {
    const fetch = mockFetch();
    const event = enqueueProgress(OTHER.id, step);

    await expect(sendProgressBatch(OTHER.id, [event])).rejects.toBeInstanceOf(SessionChangedError);
    expect(fetch.calls).toHaveLength(0);

    // Sin token (modo sin conexión): si la sesión renovada es de otra persona, tampoco.
    useSessionStore.setState({ status: 'offline', user: OTHER, accessToken: null });
    await storeSession('refresh-de-ana', USER);
    mockFetch().on('POST', REFRESH, { body: session() });
    await expect(sendProgressBatch(OTHER.id, [event])).rejects.toBeInstanceOf(SessionChangedError);
  });
});

describe('sincronización del progreso', () => {
  it('guarda el evento, lo envía y actualiza el progreso en caché', async () => {
    mockFetch().on('POST', SYNC, applyAll);
    const invalidate = jest.spyOn(queryClient, 'invalidateQueries');

    expect(recordProgress(step)).toBe(true);
    await syncProgress();

    expect(queueStatus(USER.id).pending).toBe(0);
    expect(useSyncStore.getState()).toMatchObject({ pending: 0, syncing: false, failed: false });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['progress'] });
    invalidate.mockRestore();
  });

  it('sin conexión lo deja en la cola y lo indica', async () => {
    mockFetch().on('POST', SYNC, new TypeError('Network request failed'));

    recordProgress(step);
    await syncProgress();

    expect(useSyncStore.getState()).toMatchObject({ pending: 1, syncing: false, failed: true });
  });

  it('sin sesión no guarda progreso', () => {
    useSessionStore.setState({ status: 'anonymous', user: null, accessToken: null });

    expect(recordProgress(step)).toBe(false);
    refreshSyncStatus();
    expect(useSyncStore.getState().pending).toBe(0);
  });

  it('lo que se guarda durante un envío sale al terminar', async () => {
    const fetch = mockFetch().on('POST', SYNC, applyAll);

    recordProgress(step);
    recordProgress({ ...step, position: 1 });
    await syncProgress();

    expect(queueStatus(USER.id).pending).toBe(0);
    const sent = fetch.calls.flatMap((call) => (call.body as { events: unknown[] }).events);
    expect(sent).toHaveLength(2);
  });

  it('al volver la conexión en modo sin conexión renueva la sesión', async () => {
    useSessionStore.setState({ status: 'offline', user: USER, accessToken: null });
    await storeSession('refresh-guardado', USER);
    mockFetch().on('POST', REFRESH, { body: session() });

    await resumeSync();

    expect(useSessionStore.getState().status).toBe('authenticated');
  });

  it('con sesión, al volver a la app envía lo pendiente', async () => {
    const fetch = mockFetch().on('POST', SYNC, applyAll);
    enqueueProgress(USER.id, step);

    await resumeSync();

    expect(fetch.calls.map((call) => call.path)).toEqual([SYNC]);
    expect(queueStatus(USER.id).pending).toBe(0);
  });
});
