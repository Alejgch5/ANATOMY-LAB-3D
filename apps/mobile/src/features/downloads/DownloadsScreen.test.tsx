import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { Alert } from 'react-native';

import DownloadsScreen from '../../../app/downloads';
import { rememberCachedModel } from '../../offline/models';
import { downloadPack } from '../../offline/packs';
import { readIndex } from '../../offline/storage';
import { enqueueProgress } from '../../offline/syncQueue';
import { refreshSyncStatus } from '../../services/sync';
import { usePreferences } from '../../stores/preferences';
import { useSessionStore } from '../../stores/session';
import { useSyncStore } from '../../stores/sync';
import { mockFetch } from '../../test/fetch';
import { USER } from '../../test/fixtures';
import { ASSET_ID, GLB_LOW } from '../../test/manifest';
import { fileSystemMock } from '../../test/mocks';
import { CONTENT_URL, LOW_URL, makePack, packContentText, serveText } from '../../test/packs';
import { renderWithClient } from '../../test/render';
import { useDownloadsStore } from './manager';

const fs = fileSystemMock();
const PACKS = '/api/v1/offline/packs/';
const SYNC = '/api/v1/progress/sync/';
const ROW = `pack-${ASSET_ID}`;

/** Las confirmaciones se aceptan (se pulsa el botón destructivo). */
function acceptAlerts() {
  return jest.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons) => {
    buttons?.find((button) => button.style === 'destructive')?.onPress?.();
  });
}

async function installPack(text = packContentText()) {
  mockFetch().on('GET', CONTENT_URL, serveText(text));
  fs.setDownload(LOW_URL, GLB_LOW);
  return downloadPack(makePack(text), 'LOW');
}

beforeEach(() => {
  fs.reset();
  usePreferences.setState({ locale: 'es', theme: 'system', quality: 'LOW' });
  useSessionStore.setState({ status: 'anonymous', user: null, accessToken: null });
  useSyncStore.setState({
    pending: 0,
    rejected: [],
    lastSyncAt: null,
    syncing: false,
    failed: false,
  });
  useDownloadsStore.setState({ tasks: {}, revision: 0 });
});

afterEach(() => jest.restoreAllMocks());

describe('descargas sin conexión', () => {
  it('descarga un modelo con su contenido y lo muestra al día', async () => {
    const text = packContentText();
    mockFetch()
      .on('GET', PACKS, { body: [makePack(text)] })
      .on('GET', CONTENT_URL, serveText(text));
    fs.setDownload(LOW_URL, GLB_LOW);

    await renderWithClient(<DownloadsScreen />);
    expect(await screen.findByText('[FICTICIO] Modelo de ejemplo')).toBeOnTheScreen();
    expect(screen.getByText(/1 estructura · 0 actividades/)).toBeOnTheScreen();

    // El botón dice qué modelo descarga (lectores de pantalla y pruebas en el dispositivo).
    await fireEvent.press(screen.getByLabelText('Descargar: [FICTICIO] Modelo de ejemplo'));

    expect(await screen.findByText('Al día')).toBeOnTheScreen();
    expect(readIndex().packs[ASSET_ID]?.contentVersion).toBe(makePack(text).content_version);
    expect(screen.getByTestId(`${ROW}-remove`)).toBeOnTheScreen();
    expect(screen.queryByTestId(`${ROW}-download`)).toBeNull();
  });

  it('ofrece actualizar si el servidor tiene contenido nuevo', async () => {
    await installPack();
    mockFetch().on('GET', PACKS, { body: [makePack(packContentText('Músculo renombrado'))] });

    await renderWithClient(<DownloadsScreen />);

    expect(await screen.findByText('Hay una versión nueva')).toBeOnTheScreen();
    expect(screen.getByTestId(`${ROW}-download`)).toHaveTextContent('Actualizar');
  });

  it('explica por qué no se pudo descargar (sin espacio)', async () => {
    const text = packContentText();
    mockFetch().on('GET', PACKS, { body: [makePack(text)] });
    fs.setAvailableSpace(1000);

    await renderWithClient(<DownloadsScreen />);
    await fireEvent.press(await screen.findByTestId(`${ROW}-download`));

    expect(await screen.findByTestId(`${ROW}-error`)).toHaveTextContent(
      /No hay espacio suficiente: hacen falta .* y quedan 1000 B\./,
    );
  });

  it('borra un modelo tras confirmarlo', async () => {
    const alert = acceptAlerts();
    await installPack();
    mockFetch().on('GET', PACKS, { body: [makePack(packContentText())] });

    await renderWithClient(<DownloadsScreen />);
    await fireEvent.press(await screen.findByTestId(`${ROW}-remove`));

    expect(alert).toHaveBeenCalledWith(
      'Descargas sin conexión',
      '¿Borrar «[FICTICIO] Modelo de ejemplo» del dispositivo?',
      expect.any(Array),
    );
    expect(readIndex().packs).toEqual({});
    expect(await screen.findByTestId(`${ROW}-download`)).toHaveTextContent('Descargar');
  });

  it('sin conexión muestra lo descargado y permite borrarlo', async () => {
    await installPack();
    mockFetch().on('GET', PACKS, new TypeError('Network request failed'));

    await renderWithClient(<DownloadsScreen />);

    expect(
      await screen.findByText('Sin conexión: solo se muestran los modelos descargados.'),
    ).toBeOnTheScreen();
    expect(screen.getByTestId(`${ROW}-remove`)).toBeOnTheScreen();
    expect(screen.queryByText('Al día')).toBeNull(); // sin servidor no se puede comparar
  });

  it('lo retirado del servidor se conserva hasta borrarlo', async () => {
    acceptAlerts();
    await installPack();
    mockFetch().on('GET', PACKS, { body: [] });

    await renderWithClient(<DownloadsScreen />);

    expect(
      await screen.findByText('Ya no se ofrece en el servidor: puedes conservarlo o borrarlo.'),
    ).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('remove-all'));
    expect(readIndex().packs).toEqual({});
    expect(screen.queryByTestId('remove-all')).toBeNull();
  });

  it('vacía la caché de modelos abiertos sin descargar', async () => {
    mockFetch().on('GET', PACKS, { body: [] });
    rememberCachedModel({
      assetId: ASSET_ID,
      version: '1.0.0',
      lod: 'LOW',
      model: { path: `models/${ASSET_ID}/1.0.0/low.glb`, size: 2048, sha256: null },
      manifest: { path: `models/${ASSET_ID}/1.0.0/manifest-low.json`, size: 100, sha256: null },
      lastUsed: '2026-12-21T10:00:00Z',
    });

    await renderWithClient(<DownloadsScreen />);
    expect(await screen.findByText('Caché: 2,1 KB')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('clear-cache'));

    expect(screen.getByText('Caché: 0 B')).toBeOnTheScreen();
    expect(screen.getByTestId('clear-cache')).toBeDisabled();
  });
});

describe('estado de la sincronización', () => {
  it('sin sesión invita a entrar', async () => {
    mockFetch().on('GET', PACKS, { body: [] });
    await renderWithClient(<DownloadsScreen />);
    expect(
      screen.getByText('Inicia sesión para guardar y sincronizar tu progreso.'),
    ).toBeOnTheScreen();
  });

  it('muestra lo pendiente y los rechazos, y sincroniza al pulsar', async () => {
    useSessionStore.setState({ status: 'authenticated', user: USER, accessToken: 'access' });
    const first = enqueueProgress(USER.id, {
      type: 'STEP',
      kind: 'TOUR',
      slug: 'recorrido-retirado',
      version: 1,
      position: 0,
    });
    enqueueProgress(USER.id, {
      type: 'COMPLETE',
      kind: 'LESSON',
      slug: 'leccion-ficticia',
      version: 1,
    });
    refreshSyncStatus();
    mockFetch()
      .on('GET', PACKS, { body: [] })
      .on('POST', SYNC, (request: Request) =>
        request.json().then(
          (body: { events: { id: string }[] }) =>
            new Response(
              JSON.stringify({
                results: body.events.map(({ id }) =>
                  id === first.id
                    ? { id, status: 'REJECTED', reason: 'not_published', previous: null }
                    : { id, status: 'APPLIED', reason: null, previous: null },
                ),
              }),
              { headers: { 'Content-Type': 'application/json' } },
            ),
        ),
      );

    await renderWithClient(<DownloadsScreen />);
    expect(
      screen.getByText('2 avances hechos sin conexión pendientes de enviar.'),
    ).toBeOnTheScreen();

    await fireEvent.press(screen.getByTestId('sync-now'));

    await waitFor(() =>
      expect(screen.getByText('Todo el progreso está sincronizado.')).toBeOnTheScreen(),
    );
    expect(
      screen.getByText('1 avance no se pudo aplicar (la actividad cambió o se retiró).'),
    ).toBeOnTheScreen();
    expect(
      screen.getByText('recorrido-retirado: la actividad ya no está publicada'),
    ).toBeOnTheScreen();
    expect(screen.getByText(/^Última sincronización: /)).toBeOnTheScreen();
    expect(screen.getByTestId('sync-now')).toBeDisabled();
  });
});
