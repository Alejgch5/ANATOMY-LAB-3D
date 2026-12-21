import { act, fireEvent, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import { mockFetch } from '../../test/fetch';
import { ASSET_ID, GLB_LOW, manifest, MUSCLE_ID } from '../../test/manifest';
import { fileSystemMock } from '../../test/mocks';
import { renderWithClient, resetRouter, router } from '../../test/render';
import type * as RenderHelpers from '../../test/render';
import { emit, resetWebView, sentCommands, webviewState } from '../../test/webview';
import type * as WebViewHelpers from '../../test/webview';
import { ModelViewer } from './ModelViewer';
import { ViewerOverlay } from './ViewerOverlay';

jest.mock('react-native-webview', () => ({
  WebView: jest.requireActual<typeof WebViewHelpers>('../../test/webview').MockWebView,
}));
jest.mock('expo-router', () => ({
  useRouter: () => jest.requireActual<typeof RenderHelpers>('../../test/render').router,
}));
jest.mock('./viewerPage', () => ({
  prepareViewerPage: () =>
    Promise.resolve({
      uri: 'file:///documents/anatomy-lab/viewer-hash.html',
      readAccess: 'file:///documents/anatomy-lab',
    }),
}));

const fs = fileSystemMock();
const STATE = {
  status: 'ready' as const,
  progress: 1,
  error: null,
  asset: { id: ASSET_ID, title: '[FICTICIO] Modelo de ejemplo', lod: 'LOW', fictitious: true },
  structures: 1,
  layers: [
    { layer: 'MUSCLES' as const, visible: true, opacity: 1, dissected: false, structures: 1 },
  ],
  selection: [],
  pickedSide: null,
  hidden: 0,
  isolated: null,
  locked: false,
  quality: 'LOW' as const,
};

beforeEach(() => {
  fs.reset();
  resetWebView();
  resetRouter();
  mockFetch().on('GET', `/api/v1/anatomy/assets/${ASSET_ID}/manifest/`, {
    body: manifest({ LOW: fs.sha256(GLB_LOW) }),
  });
  fs.setDownload('http://assets.test/dev-assets/ficticio/low.glb', GLB_LOW);
});

describe('visor 3D en la app', () => {
  it('carga el modelo cuando la página está lista y avisa al terminar', async () => {
    const loaded = jest.fn();
    await renderWithClient(
      <ModelViewer assetId={ASSET_ID} onLoaded={loaded}>
        {(api) => <Text>{api.manifest.asset.title}</Text>}
      </ModelViewer>,
    );

    expect(await screen.findByTestId('viewer-webview')).toBeOnTheScreen();
    expect(webviewState.props?.source?.uri).toBe('file:///documents/anatomy-lab/viewer-hash.html');
    expect(webviewState.props?.injectedJavaScriptBeforeContentLoaded).toContain('"quality":"LOW"');
    expect(sentCommands()).toEqual([]); // nada hasta que la página avisa de que está lista

    await act(() => {
      emit({ type: 'ready', webgl: true, webgl2: true, quality: 'LOW' });
    });
    expect(sentCommands()).toEqual([
      { type: 'load', manifestUrl: `models/${ASSET_ID}/1.0.0/manifest-low.json` },
    ]);
    expect(screen.getByText('Cargando el modelo…')).toBeOnTheScreen();

    await act(() => {
      emit({ type: 'state', state: STATE });
      emit({ type: 'loaded', assetId: ASSET_ID, lod: 'LOW', durationMs: 120 });
    });
    expect(loaded).toHaveBeenCalledWith(expect.objectContaining({ state: STATE }));
    expect(screen.queryByText('Cargando el modelo…')).toBeNull();
    expect(screen.getByText('[FICTICIO] Modelo de ejemplo')).toBeOnTheScreen();
  });

  it.each([
    ['iOS', 'onContentProcessDidTerminate'],
    ['Android', 'onRenderProcessGone'],
  ] as const)(
    'si el sistema cierra la página (%s), monta otra WebView y vuelve a pedir el modelo',
    async (_platform, handler) => {
      await renderWithClient(<ModelViewer assetId={ASSET_ID} />);
      await screen.findByTestId('viewer-webview');
      await act(() => {
        emit({ type: 'ready', webgl: true, webgl2: true, quality: 'LOW' });
      });
      expect(webviewState.mounts).toBe(1);

      const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
      await act(() => {
        webviewState.props?.[handler]?.();
      });
      expect(warn).toHaveBeenCalledWith(expect.stringContaining('se monta una nueva'));
      warn.mockRestore();
      // Una WebView nueva: en Android la que perdió su proceso no se puede recargar.
      expect(webviewState.mounts).toBe(2);
      expect(webviewState.reloads).toBe(0);
      expect(screen.getByText(/El sistema cerró el visor/)).toBeOnTheScreen();
      await act(() => {
        emit({ type: 'ready', webgl: true, webgl2: true, quality: 'LOW' });
      });

      expect(sentCommands().filter((command) => command?.type === 'load')).toHaveLength(2);
    },
  );

  it('explica que el dispositivo no admite WebGL o que falló la carga', async () => {
    await renderWithClient(<ModelViewer assetId={ASSET_ID} />);
    await screen.findByTestId('viewer-webview');

    await act(() => {
      emit({ type: 'ready', webgl: false, webgl2: false, quality: 'LOW' });
    });
    expect(screen.getByText(/no admite WebGL/)).toBeOnTheScreen();
    await act(() => {
      emit({ type: 'error', code: 'parse', message: 'GLB dañado' });
    });
    expect(screen.getByText('No se pudo cargar el modelo: GLB dañado')).toBeOnTheScreen();
  });

  it('sin conexión ni copia local lo explica', async () => {
    mockFetch().on('GET', `/api/v1/anatomy/assets/${ASSET_ID}/manifest/`, new TypeError('sin red'));

    await renderWithClient(<ModelViewer assetId={ASSET_ID} />);

    expect(await screen.findByText(/Este contenido no está descargado/)).toBeOnTheScreen();
  });
});

describe('controles sobre el visor', () => {
  it('muestra la estructura tocada y sus acciones', async () => {
    const send = jest.fn();
    const clear = jest.fn();
    await renderWithClient(
      <ViewerOverlay
        manifest={manifest()}
        state={STATE}
        send={send}
        selection={{ id: MUSCLE_ID, laterality: 'LEFT' }}
        onClearSelection={clear}
      />,
    );

    expect(screen.getByText('[FICTICIO] Músculo de ejemplo A')).toBeOnTheScreen();
    expect(screen.getByText('Músculo · lado izquierdo')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('viewer-open-card'));
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/structures/[id]',
      params: { id: MUSCLE_ID },
    });
    await fireEvent.press(screen.getByRole('button', { name: 'Aislar' }));
    expect(send).toHaveBeenCalledWith({ type: 'isolate', ids: [MUSCLE_ID], mode: 'ghost' });
    await fireEvent.press(screen.getByRole('button', { name: 'Ocultar' }));
    expect(send).toHaveBeenCalledWith({ type: 'hide', ids: [MUSCLE_ID] });
    expect(clear).toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('viewer-layers'));
    await fireEvent(screen.getByTestId('layer-MUSCLES'), 'valueChange', false);
    expect(send).toHaveBeenCalledWith({
      type: 'setLayerVisible',
      layer: 'MUSCLES',
      visible: false,
    });
    await fireEvent.press(screen.getByRole('button', { name: 'Vistas' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Posterior' }));
    expect(send).toHaveBeenCalledWith({ type: 'setView', view: 'POSTERIOR' });
    await fireEvent.press(screen.getByRole('button', { name: 'Restablecer' }));
    expect(send).toHaveBeenCalledWith({ type: 'resetAll' });
    expect(screen.getByText(/Autoría de ejemplo/)).toBeOnTheScreen();
  });

  it('sin selección invita a tocar el modelo', async () => {
    await renderWithClient(
      <ViewerOverlay
        manifest={manifest()}
        state={null}
        send={jest.fn()}
        selection={null}
        onClearSelection={jest.fn()}
      />,
    );

    expect(screen.getByText('Toca una estructura para ver su ficha.')).toBeOnTheScreen();
  });
});
