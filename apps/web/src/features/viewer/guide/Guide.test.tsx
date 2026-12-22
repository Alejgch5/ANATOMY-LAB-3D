import type * as ViewerCore from '@anatomy-lab/viewer-core';
import { AnatomyViewer } from '@anatomy-lab/viewer-core';
import { screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { apiError, json, type RouteKey, sessionFor, testUser } from '../../../test/api';
import {
  completed,
  makeLearningDetail,
  makeLearningItem,
  makeProgress,
  SLUGS,
} from '../../../test/learning';
import { currentPath, renderApp } from '../../../test/render';
import { ASSET_ID, IDS, mockViewerApi } from '../../../test/viewer';
import type * as Device from '../device';
import { hasWebGL } from '../device';
import { useViewerPreferences } from '../viewerPreferences';

vi.mock('../ViewerCanvas', async () => {
  const { FakeViewerCanvas } = await import('../../../test/viewer');
  return { ViewerCanvas: FakeViewerCanvas };
});

vi.mock('@anatomy-lab/viewer-core', async (importOriginal) => {
  const actual = await importOriginal<typeof ViewerCore>();
  const { fakeParser } = await import('../../../test/viewer');
  return { ...actual, createGltfParser: () => fakeParser() };
});

vi.mock('../device', async (importOriginal) => {
  const actual = await importOriginal<typeof Device>();
  return { ...actual, hasWebGL: vi.fn(() => true) };
});

const initialPreferences = useViewerPreferences.getInitialState();

beforeEach(() => {
  useViewerPreferences.setState(initialPreferences, true);
  vi.mocked(hasWebGL).mockReturnValue(true);
  vi.restoreAllMocks();
});

const LESSON_API = `GET /api/v1/learning/lessons/${SLUGS.LESSON}/` as RouteKey;
const LESSON_PROGRESS = `/api/v1/progress/activities/lessons/${SLUGS.LESSON}/`;
const lesson = makeLearningItem('LESSON');
const VIEWER = `/viewer/${ASSET_ID}?calidad=alta`;

/** Espera a que el modelo y la guía estén listos. */
async function openGuide(path: string) {
  const view = renderApp(path);
  const guide = await screen.findByRole(
    'region',
    { name: 'Guía de la actividad' },
    { timeout: 3000 },
  );
  return { ...view, guide };
}

function stepParam(router: ReturnType<typeof renderApp>['router']) {
  return new URLSearchParams(router.state.location.search).get('paso');
}

describe('guía de una actividad en el visor', () => {
  it('abre la lección en su primer paso, aplica la escena de cada paso y conserva el paso entre pestañas', async () => {
    const applyScene = vi.spyOn(AnatomyViewer.prototype, 'applyScene');
    const api = mockViewerApi();
    api.on(LESSON_API, () => json(makeLearningDetail()));
    const { user, router, guide } = await openGuide(`${VIEWER}&leccion=${SLUGS.LESSON}`);

    expect(screen.getByRole('tab', { name: 'Guía' })).toHaveAttribute('aria-selected', 'true');
    expect(
      within(guide).getByRole('heading', { name: '[FICTICIO] Lección de ejemplo del brazo' }),
    ).toBeInTheDocument();
    expect(within(guide).getByRole('progressbar', { name: 'Paso 1 de 3' })).toHaveAttribute(
      'aria-valuenow',
      '1',
    );
    expect(
      within(guide).getByRole('heading', { name: '[FICTICIO] Introducción' }),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(applyScene).toHaveBeenLastCalledWith({
        view: 'ANTERIOR',
        focus: [IDS.muscle],
        select: [IDS.muscle],
      }),
    );
    await waitFor(() => expect(stepParam(router)).toBe('1'));
    expect(screen.getByText('Paso 1 de 3: [FICTICIO] Introducción')).toBeInTheDocument();
    expect(within(guide).getByRole('button', { name: 'Anterior' })).toBeDisabled();

    await user.click(within(guide).getByRole('button', { name: 'Siguiente' }));

    expect(within(guide).getByRole('heading', { name: '[FICTICIO] Capas' })).toBeInTheDocument();
    expect(
      within(guide).getByRole('img', { name: '[FICTICIO] Esquema de rectángulos de colores' }),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(applyScene).toHaveBeenLastCalledWith({ hide: [IDS.skin], labels: 'selection' }),
    );
    await waitFor(() => expect(stepParam(router)).toBe('2'));

    // La escena se aplica de verdad al visor: la piel aparece oculta en la lista.
    await user.click(screen.getByRole('tab', { name: 'Estructuras' }));
    expect(
      await screen.findByRole('button', { name: /^\[FICTICIO\] Piel de ejemplo.*no visible/ }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: 'Guía' }));
    expect(screen.getByRole('progressbar', { name: 'Paso 2 de 3' })).toBeInTheDocument();

    // Último paso sin sesión: no se puede completar, pero sí iniciar sesión y volver aquí.
    await user.click(screen.getByRole('button', { name: 'Siguiente' }));
    expect(screen.getByRole('progressbar', { name: 'Paso 3 de 3' })).toBeInTheDocument();
    await waitFor(() => expect(applyScene).toHaveBeenLastCalledWith({}));
    expect(screen.queryByRole('button', { name: 'Siguiente' })).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Completar la actividad' }),
    ).not.toBeInTheDocument();
    await waitFor(() => expect(stepParam(router)).toBe('3'));
    expect(
      screen.getByRole('link', { name: 'Inicia sesión para guardar tu progreso.' }),
    ).toHaveAttribute(
      'href',
      `/login?next=${encodeURIComponent(`/viewer/${ASSET_ID}?calidad=alta&leccion=${SLUGS.LESSON}&paso=3`)}`,
    );
    expect(api.requests.filter((request) => request.url.includes('/progress/'))).toHaveLength(0);
  });

  it('con sesión, retoma el paso guardado, guarda cada paso y completa la actividad', async () => {
    const api = mockViewerApi();
    api.on('POST /api/v1/auth/refresh/', () => json(sessionFor()));
    api.on('GET /api/v1/users/me/', () => json(testUser));
    api.on(LESSON_API, () => json(makeLearningDetail()));
    api.on(`GET ${LESSON_PROGRESS}` as RouteKey, () => json(makeProgress(lesson)));
    api.on(`PUT ${LESSON_PROGRESS}` as RouteKey, async (request) => {
      const { position } = (await request.json()) as { position: number };
      return json(makeProgress(lesson, { position }));
    });
    api.on(`POST ${LESSON_PROGRESS}complete/` as RouteKey, () => json(completed(lesson)));
    const { user, router } = await openGuide(`${VIEWER}&leccion=${SLUGS.LESSON}`);

    // Sin ?paso=, abre en el paso guardado (el segundo).
    expect(await screen.findByRole('progressbar', { name: 'Paso 2 de 3' })).toBeInTheDocument();
    await waitFor(() => expect(stepParam(router)).toBe('2'));
    const saved = () => api.calls(`PUT ${LESSON_PROGRESS}` as RouteKey);
    await waitFor(() => expect(saved()).toHaveLength(1));
    await expect(saved()[0]?.json()).resolves.toEqual({ position: 1 });

    await user.click(screen.getByRole('button', { name: 'Siguiente' }));
    await waitFor(() => expect(saved()).toHaveLength(2));
    await expect(saved()[1]?.json()).resolves.toEqual({ position: 2 });

    await user.click(screen.getByRole('button', { name: 'Completar la actividad' }));
    expect(await screen.findByRole('button', { name: 'Actividad completada' })).toBeDisabled();
    expect(api.calls(`POST ${LESSON_PROGRESS}complete/` as RouteKey)).toHaveLength(1);
    expect(
      screen.queryByRole('link', { name: 'Inicia sesión para guardar tu progreso.' }),
    ).not.toBeInTheDocument();
  });

  it('?paso= abre ese paso de un recorrido; al salir de la guía vuelven las estructuras', async () => {
    const api = mockViewerApi();
    api.on(`GET /api/v1/learning/tours/${SLUGS.TOUR}/` as RouteKey, () =>
      json(makeLearningDetail('TOUR')),
    );
    const { user, router, guide } = await openGuide(`${VIEWER}&recorrido=${SLUGS.TOUR}&paso=2`);

    expect(screen.getByRole('progressbar', { name: 'Paso 2 de 2' })).toBeInTheDocument();
    expect(within(guide).getByRole('heading', { name: '[FICTICIO] Destino' })).toBeInTheDocument();
    // Una parada sin título se nombra por su estructura.
    await user.click(within(guide).getByRole('button', { name: 'Anterior' }));
    expect(
      within(guide).getByRole('heading', { name: '[FICTICIO] Nervio de ejemplo' }),
    ).toBeInTheDocument();

    expect(screen.getByRole('link', { name: 'Ver la actividad' })).toHaveAttribute(
      'href',
      `/learning/tours/${SLUGS.TOUR}`,
    );
    await user.click(screen.getByRole('link', { name: 'Salir de la guía' }));

    await waitFor(() => expect(currentPath(router)).toBe(`/viewer/${ASSET_ID}`));
    expect(screen.queryByRole('tab', { name: 'Guía' })).not.toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Estructuras' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
  });

  it('si la actividad usa otro modelo, ofrece abrirlo', async () => {
    const other = 'a0000000-0000-4000-8000-0000000000bb';
    const api = mockViewerApi();
    api.on(LESSON_API, () =>
      json(makeLearningDetail('LESSON', { asset: { id: other, title: '[FICTICIO] Otro' } })),
    );
    renderApp(`${VIEWER}&leccion=${SLUGS.LESSON}`);

    expect(await screen.findByText('Esta actividad usa otro modelo 3D.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Abrir su modelo' })).toHaveAttribute(
      'href',
      `/viewer/${other}?leccion=${SLUGS.LESSON}`,
    );
  });

  it('avisa si alguna estructura del paso no está en el modelo', async () => {
    const detail = makeLearningDetail();
    const [first] = detail.steps;
    if (first) first.scene = { select: [IDS.outside, IDS.muscle] };
    const api = mockViewerApi();
    api.on(LESSON_API, () => json(detail));
    await openGuide(`${VIEWER}&leccion=${SLUGS.LESSON}`);

    expect(
      await screen.findByText(
        'Algunas estructuras de este paso no están en el modelo y no se muestran.',
      ),
    ).toBeInTheDocument();
  });

  it('informa si la actividad no existe', async () => {
    const api = mockViewerApi();
    api.on(LESSON_API, () => apiError(404, 'not_found', 'No encontrado.'));
    renderApp(`${VIEWER}&leccion=${SLUGS.LESSON}`);

    expect(
      await screen.findByText(/No se pudo cargar la actividad\. No encontrado\./),
    ).toBeInTheDocument();
  });
});
