import type * as ViewerCore from '@anatomy-lab/viewer-core';
import { AnatomyViewer } from '@anatomy-lab/viewer-core';
import { act, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AppProviders } from '../../../app/AppProviders';
import { queryClient } from '../../../services/queryClient';
import { apiError, mockApi } from '../../../test/api';
import { ASSET_ID, IDS, mockViewerApi } from '../../../test/viewer';
import type * as Device from '../../viewer/device';
import { hasWebGL } from '../../viewer/device';
import { QuizViewer, type QuizViewerProps } from './QuizViewer';

vi.mock('../../viewer/ViewerCanvas', async () => {
  const { FakeViewerCanvas } = await import('../../../test/viewer');
  return { ViewerCanvas: FakeViewerCanvas };
});

vi.mock('@anatomy-lab/viewer-core', async (importOriginal) => {
  const actual = await importOriginal<typeof ViewerCore>();
  const { fakeParser } = await import('../../../test/viewer');
  return { ...actual, createGltfParser: () => fakeParser() };
});

vi.mock('../../viewer/device', async (importOriginal) => {
  const actual = await importOriginal<typeof Device>();
  return { ...actual, hasWebGL: vi.fn(() => true) };
});

beforeEach(() => {
  vi.mocked(hasWebGL).mockReturnValue(true);
});

/** Cargas del manifiesto: el espía guarda el visor (`this`) de cada una. */
let loads: { mock: { contexts: unknown[] } } = { mock: { contexts: [] } };

/** Visor que creó el componente: el de su primera carga del manifiesto. */
async function loadedViewer(): Promise<AnatomyViewer> {
  await waitFor(
    () => {
      const viewer = loads.mock.contexts[0] as AnatomyViewer | undefined;
      expect(viewer?.state.structures.length).toBeGreaterThan(0);
    },
    { timeout: 3000 },
  );
  return loads.mock.contexts[0] as AnatomyViewer;
}

function quiz(overrides: Partial<QuizViewerProps> = {}) {
  // Sin implementación propia: el espía llama a la carga real y guarda el visor (`this`).
  loads = vi.spyOn(AnatomyViewer.prototype, 'loadManifest');
  const props: QuizViewerProps = {
    assetId: ASSET_ID,
    questionKey: '0',
    highlight: [],
    pickable: false,
    picked: null,
    onPick: vi.fn(),
    ...overrides,
  };
  const view = render(
    <AppProviders client={queryClient}>
      <QuizViewer {...props} />
    </AppProviders>,
  );
  const rerender = (next: Partial<QuizViewerProps>) =>
    view.rerender(
      <AppProviders client={queryClient}>
        <QuizViewer {...props} {...next} />
      </AppProviders>,
    );
  return { props, rerender };
}

const pick = (viewer: AnatomyViewer, structureId: string | null) =>
  act(() => {
    if (structureId) viewer.select(structureId);
    viewer.events.emit('pick', { structureId, additive: false, laterality: null });
  });

describe('visor del examen', () => {
  it('spotter: resalta y encuadra la estación, sin nombres, y un clic no la cambia', async () => {
    mockViewerApi();
    const frame = vi.spyOn(AnatomyViewer.prototype, 'frameStructures');
    const { props } = quiz({ highlight: [IDS.muscle] });

    const viewer = await loadedViewer();

    await waitFor(() => expect(viewer.state.selection).toEqual([IDS.muscle]));
    expect(viewer.state.labels).toBe('none');
    expect(frame).toHaveBeenCalledWith([IDS.muscle]);
    expect(screen.getByRole('application', { name: 'Modelo 3D de la pregunta' })).toBeVisible();
    expect(screen.getByText('Capas')).toBeInTheDocument();
    pick(viewer, IDS.bone);
    expect(viewer.state.selection).toEqual([IDS.muscle]);
    expect(props.onPick).not.toHaveBeenCalled();
  });

  it('identificación: el clic es la respuesta y luego se revela la correcta', async () => {
    mockViewerApi();
    const { props, rerender } = quiz({ pickable: true });

    const viewer = await loadedViewer();
    pick(viewer, IDS.bone);
    expect(props.onPick).toHaveBeenCalledWith(IDS.bone);
    rerender({ picked: IDS.bone });
    await waitFor(() => expect(viewer.state.selection).toEqual([IDS.bone]));

    // Tras contestar: sin clics y con la respuesta correcta resaltada.
    rerender({ picked: IDS.bone, pickable: false, highlight: [IDS.nerve] });
    await waitFor(() => expect(viewer.state.selection).toEqual([IDS.nerve]));
    pick(viewer, null);
    expect(viewer.state.selection).toEqual([IDS.nerve]);
    expect(props.onPick).toHaveBeenCalledTimes(1);
  });

  it('sin WebGL avisa de que las preguntas 3D no se pueden mostrar', () => {
    vi.mocked(hasWebGL).mockReturnValue(false);
    mockViewerApi();
    quiz();

    expect(screen.getByText(/Las preguntas 3D necesitan WebGL/)).toBeInTheDocument();
  });

  it('avisa si el modelo no se puede cargar', async () => {
    mockApi({
      [`GET /api/v1/anatomy/assets/${ASSET_ID}/manifest/`]: () =>
        apiError(404, 'not_found', 'No encontrado.'),
    });
    quiz();

    expect(await screen.findByText('No se pudo cargar el modelo 3D.')).toBeInTheDocument();
  });
});
