import {
  ATTEMPT_ID,
  makeAttempt,
  makeFeedback,
  makeItem,
  STRUCTURE_ID,
} from '@anatomy-lab/anatomy-domain/testing';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';

import AttemptScreen from '../../../app/attempts/[id]';
import { usePreferences } from '../../stores/preferences';
import { useSessionStore } from '../../stores/session';
import { mockFetch } from '../../test/fetch';
import { USER } from '../../test/fixtures';
import { ASSET_ID, GLB_LOW, manifest } from '../../test/manifest';
import { fileSystemMock } from '../../test/mocks';
import { renderWithClient, resetRouter } from '../../test/render';
import type * as RenderHelpers from '../../test/render';
import { emit, resetWebView, sentCommands } from '../../test/webview';
import type * as WebViewHelpers from '../../test/webview';

jest.mock('expo-router', () => ({
  useRouter: () => jest.requireActual<typeof RenderHelpers>('../../test/render').router,
  useLocalSearchParams: () => ({ id: 'b0000000-0000-4000-8000-0000000000b1' }),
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
const ATTEMPT = `/api/v1/assessments/attempts/${ATTEMPT_ID}/`;
const answerPath = (position: number) => `${ATTEMPT}items/${position}/answer/`;
const MODEL = { id: ASSET_ID, title: '[FICTICIO] Modelo de ejemplo', version: '1.0.0' };

async function loadViewer() {
  await screen.findByTestId('viewer-webview');
  await act(() => {
    emit({ type: 'ready', webgl: true, webgl2: true, quality: 'LOW' });
  });
  await act(() => {
    emit({ type: 'loaded', assetId: ASSET_ID, lod: 'LOW', durationMs: 80 });
  });
}

beforeEach(() => {
  fs.reset();
  resetWebView();
  resetRouter();
  usePreferences.setState({ locale: 'es', theme: 'system', quality: 'LOW' });
  useSessionStore.setState({ status: 'authenticated', user: USER, accessToken: 'access' });
  fs.setDownload('http://assets.test/dev-assets/ficticio/low.glb', GLB_LOW);
});

describe('intento de evaluación en la app', () => {
  it('en práctica corrige cada respuesta al momento y termina con los resultados', async () => {
    const answered = makeItem({
      answer: { option: 'b' },
      answered_at: '2026-12-20T10:01:00Z',
      feedback: makeFeedback(),
    });
    const fetch = mockFetch()
      .on('GET', ATTEMPT, { body: makeAttempt() })
      .on('PUT', answerPath(0), { body: answered })
      .on('POST', `${ATTEMPT}finish/`, {
        body: makeAttempt({
          status: 'FINISHED',
          answered_count: 1,
          correct_count: 1,
          score_percent: 50,
          finished_at: '2026-12-20T10:02:00Z',
          items: [answered, makeItem({ position: 1 })],
        }),
      });

    await renderWithClient(<AttemptScreen />);

    expect(await screen.findByText('Pregunta 1 de 2')).toBeOnTheScreen();
    expect(screen.getByTestId('question-answer')).toBeDisabled();
    await fireEvent.press(screen.getByTestId('question-options-b'));
    await fireEvent.press(screen.getByTestId('question-answer'));

    expect(await screen.findByText('Correcto')).toBeOnTheScreen();
    expect(fetch.calls.find((call) => call.method === 'PUT')?.body).toEqual({ option: 'b' });
    expect(screen.getByText(/pertenece a: Sistema óseo/)).toBeOnTheScreen();
    expect(screen.queryByTestId('question-answer')).toBeNull(); // ya corregida

    await fireEvent.press(screen.getByTestId('question-next'));
    expect(screen.getByText('Pregunta 2 de 2')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('attempt-finish'));

    expect(await screen.findByTestId('attempt-results')).toBeOnTheScreen();
    expect(screen.getByText('1 de 2 correctas (50 %)')).toBeOnTheScreen();
  });

  it('identificación 3D: se elige tocando el modelo y se envía la estructura', async () => {
    const item = makeItem({
      kind: 'IDENTIFY_3D',
      options: [],
      prompt: { es: 'Toca el hueso A', en: '' },
    });
    const fetch = mockFetch()
      .on('GET', ATTEMPT, { body: makeAttempt({ mode: 'EXAM', asset: MODEL, items: [item] }) })
      .on('GET', `/api/v1/anatomy/assets/${ASSET_ID}/manifest/`, {
        body: manifest({ LOW: fs.sha256(GLB_LOW) }),
      })
      .on('PUT', answerPath(0), { body: { ...item, answer: { structure_id: STRUCTURE_ID } } });

    await renderWithClient(<AttemptScreen />);
    await loadViewer();
    expect(sentCommands()).toEqual(
      expect.arrayContaining([{ type: 'lockSelection', ids: null }, { type: 'frameAll' }]),
    );
    expect(screen.getByText('Toca la estructura en el modelo y confirma.')).toBeOnTheScreen();

    await act(() => {
      emit({ type: 'pick', structureId: STRUCTURE_ID, laterality: null, locked: false });
    });
    expect(screen.getByText('Elegida: ✓')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('question-answer'));

    await waitFor(() =>
      expect(fetch.calls.find((call) => call.method === 'PUT')?.body).toEqual({
        structure_id: STRUCTURE_ID,
      }),
    );
  });

  it('spotter: fija la estructura señalada, cuenta la estación y envía el nombre escrito', async () => {
    const station = makeItem({
      kind: 'SPOTTER',
      options: [],
      highlight: [STRUCTURE_ID],
      station_seconds: 45,
    });
    const deadline = new Date(Date.now() + 5 * 60_000).toISOString();
    const fetch = mockFetch()
      .on('GET', ATTEMPT, {
        body: makeAttempt({ mode: 'EXAM', asset: MODEL, deadline, items: [station] }),
      })
      .on('GET', `/api/v1/anatomy/assets/${ASSET_ID}/manifest/`, {
        body: manifest({ LOW: fs.sha256(GLB_LOW) }),
      })
      .on('POST', `${ATTEMPT}items/0/open/`, {
        body: { ...station, opened_at: new Date().toISOString() },
      })
      .on('PUT', answerPath(0), { body: { ...station, answer: { text: 'hueso a' } } });

    await renderWithClient(<AttemptScreen />);

    expect(await screen.findByTestId('attempt-timer')).toHaveTextContent(
      /Tiempo restante: \d:\d\d/,
    );
    await waitFor(() =>
      expect(fetch.calls.filter((call) => call.path.endsWith('/open/'))).toHaveLength(1),
    );
    await loadViewer();
    expect(sentCommands()).toEqual(
      expect.arrayContaining([
        { type: 'lockSelection', ids: [STRUCTURE_ID] },
        { type: 'frame', ids: [STRUCTURE_ID] },
      ]),
    );

    await fireEvent.changeText(screen.getByTestId('spotter-answer'), '  hueso a ');
    await fireEvent.press(screen.getByTestId('question-answer'));

    await waitFor(() =>
      expect(fetch.calls.find((call) => call.method === 'PUT')?.body).toEqual({ text: 'hueso a' }),
    );
  });

  it('un intento terminado muestra los resultados', async () => {
    mockFetch().on('GET', ATTEMPT, {
      body: makeAttempt({ status: 'EXPIRED', passed: false, passing_percent: 60 }),
    });

    await renderWithClient(<AttemptScreen />);

    expect(await screen.findByTestId('attempt-results')).toBeOnTheScreen();
    expect(screen.getByText('No aprobado')).toBeOnTheScreen();
    expect(screen.getByText('Se acabó el tiempo.')).toBeOnTheScreen();
  });
});
