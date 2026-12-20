import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { page } from '../../test/anatomy';
import { apiError, json, mockApi, type RouteKey, sessionFor, testUser } from '../../test/api';
import {
  completed,
  makeDashboard,
  makeLearningDetail,
  makeLearningItem,
  makeProgress,
  makeStructureProgress,
  notStarted,
  REFS,
  SLUGS,
} from '../../test/learning';
import { currentPath, renderApp } from '../../test/render';
import { ASSET_ID, testRegions } from '../../test/viewer';

const ITEMS = 'GET /api/v1/learning/items/';
const HISTORY = 'GET /api/v1/progress/activities/';
const LESSON_PATH = `/learning/lessons/${SLUGS.LESSON}`;
const LESSON_API = `/api/v1/learning/lessons/${SLUGS.LESSON}/`;
const LESSON_PROGRESS = `/api/v1/progress/activities/lessons/${SLUGS.LESSON}/`;

const lesson = makeLearningItem('LESSON');
const tour = makeLearningItem('TOUR');
const dissection = makeLearningItem('DISSECTION');

/** Sesión abierta (el refresco silencioso devuelve un acceso válido). */
const signedIn = {
  'POST /api/v1/auth/refresh/': () => json(sessionFor()),
  'GET /api/v1/users/me/': () => json(testUser),
};

function catalogApi(overrides: Partial<Record<RouteKey, () => Response>> = {}) {
  return mockApi({
    [ITEMS]: () => json(page([lesson, tour, dissection])),
    'GET /api/v1/anatomy/regions/': () => json(testRegions),
    ...overrides,
  });
}

describe('catálogo de actividades (/learning)', () => {
  it('agrupa las actividades publicadas por tipo e invita a iniciar sesión', async () => {
    const api = catalogApi();
    renderApp('/learning');

    expect(await screen.findByRole('heading', { name: 'Lecciones', level: 2 })).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Recorridos guiados', level: 2 }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Disecciones guiadas', level: 2 }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: '[FICTICIO] Lección de ejemplo del brazo' }),
    ).toHaveAttribute('href', LESSON_PATH);
    expect(
      screen.getByRole('link', { name: '[FICTICIO] Disección de ejemplo del brazo' }),
    ).toHaveAttribute('href', `/learning/dissections/${SLUGS.DISSECTION}`);
    // Plural correcto y marca de contenido ficticio en cada tarjeta.
    expect(screen.getAllByText('10 min · 3 pasos · Brazo')).toHaveLength(1);
    expect(screen.getAllByText('10 min · 2 pasos · Brazo')).toHaveLength(2);
    expect(screen.getAllByText('FICTICIO')).toHaveLength(3);
    expect(
      screen.getByRole('link', {
        name: 'Inicia sesión para guardar tu progreso y recibir recomendaciones.',
      }),
    ).toHaveAttribute('href', '/login?next=/learning');
    // Sin sesión no se pide el historial.
    expect(api.calls(HISTORY)).toHaveLength(0);
    expect(document.title).toContain('Aprendizaje');
  });

  it('filtra por tipo y nivel en la API', async () => {
    const api = catalogApi();
    const { user } = renderApp('/learning');
    await screen.findByRole('heading', { name: 'Lecciones', level: 2 });

    await user.selectOptions(screen.getByLabelText('Tipo'), 'Recorridos guiados');
    await user.selectOptions(screen.getByLabelText('Nivel'), 'Avanzado');

    await waitFor(() => {
      const url = new URL(api.calls(ITEMS).at(-1)?.url ?? 'http://x');
      expect(url.searchParams.get('kind')).toBe('TOUR');
      expect(url.searchParams.get('level')).toBe('ADVANCED');
    });
    expect(screen.queryByRole('heading', { name: 'Lecciones', level: 2 })).not.toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Recorridos guiados', level: 2 }),
    ).toBeInTheDocument();
  });

  it('las actividades reales muestran el estado de su revisión académica', async () => {
    catalogApi({
      [ITEMS]: () =>
        json(
          page([
            {
              ...lesson,
              is_fictitious: false,
              academic_review: { status: 'PENDING', reviewed_at: null },
            },
            {
              ...tour,
              is_fictitious: false,
              academic_review: { status: 'APPROVED', reviewed_at: '2026-12-13T10:00:00Z' },
            },
          ]),
        ),
    });
    renderApp('/learning');

    expect(await screen.findByText('Pendiente de revisión')).toHaveAttribute(
      'title',
      'Pendiente de revisión académica: un revisor académico todavía no ha validado esta versión.',
    );
    expect(screen.getByText('Revisado')).toHaveAttribute(
      'title',
      'Aprobado en la revisión académica del 13 de diciembre de 2026.',
    );
    expect(screen.queryByText('FICTICIO')).toBeNull();
  });

  it('informa si no hay actividades con los filtros elegidos', async () => {
    catalogApi({ [ITEMS]: () => json(page([])) });
    renderApp('/learning');

    expect(
      await screen.findByText('No hay actividades publicadas con estos filtros.'),
    ).toBeInTheDocument();
  });

  it('con sesión, marca el estado de cada actividad', async () => {
    catalogApi({
      ...signedIn,
      [HISTORY]: () => json(page([makeProgress(lesson), completed(tour)])),
    });
    renderApp('/learning');

    expect(await screen.findByText('En curso · paso 2 de 3')).toBeInTheDocument();
    expect(screen.getByText('Completada')).toBeInTheDocument();
    expect(
      screen.queryByText('Inicia sesión para guardar tu progreso y recibir recomendaciones.'),
    ).not.toBeInTheDocument();
  });
});

describe('página de una actividad', () => {
  it('se lee entera sin 3D: objetivos, estructuras, pasos, imagen y bibliografía', async () => {
    const api = mockApi({ [`GET ${LESSON_API}` as RouteKey]: () => json(makeLearningDetail()) });
    renderApp(LESSON_PATH);

    expect(
      await screen.findByRole('heading', {
        name: '[FICTICIO] Lección de ejemplo del brazo',
        level: 1,
      }),
    ).toBeInTheDocument();
    expect(screen.getByText('[FICTICIO] Objetivo de prueba uno')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '[FICTICIO] Músculo de ejemplo' })).toHaveAttribute(
      'href',
      `/atlas/structures/${REFS.muscle.id}`,
    );
    expect(
      screen.getByRole('heading', { name: /^1\.\s*\[FICTICIO\] Introducción$/ }),
    ).toBeInTheDocument();
    expect(screen.getByText('Segundo párrafo de prueba.')).toBeInTheDocument();
    // La imagen lleva su texto alternativo, su licencia y su atribución.
    expect(
      screen.getByRole('img', { name: '[FICTICIO] Esquema de rectángulos de colores' }),
    ).toHaveAttribute('src', '/dev-assets/ficticio/brazo/v1/esquema-anterior.png');
    expect(screen.getByText(/Licencia: \[FICTICIO\] Licencia de prueba/)).toBeInTheDocument();
    expect(
      screen.getByText('[FICTICIO] Manual de anatomía de prueba. Editorial ficticia; 2026.'),
    ).toBeInTheDocument();
    expect(screen.getByText('(p. 12)')).toBeInTheDocument();

    // Empezar abre el visor con la guía; cada paso con escena tiene su enlace.
    expect(screen.getByRole('link', { name: 'Empezar en el visor 3D' })).toHaveAttribute(
      'href',
      `/viewer/${ASSET_ID}?leccion=${SLUGS.LESSON}`,
    );
    expect(
      screen.getByRole('link', { name: 'Ver este paso en el modelo 3D: [FICTICIO] Capas' }),
    ).toHaveAttribute('href', `/viewer/${ASSET_ID}?leccion=${SLUGS.LESSON}&paso=2`);
    // El último paso no tiene escena: no ofrece abrirlo en 3D.
    expect(
      screen.queryByRole('link', { name: 'Ver este paso en el modelo 3D: [FICTICIO] Resumen' }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'Inicia sesión para guardar tu progreso.' }),
    ).toHaveAttribute('href', `/login?next=${encodeURIComponent(LESSON_PATH)}`);
    expect(api.calls(`GET ${LESSON_PROGRESS}` as RouteKey)).toHaveLength(0);
  });

  it('una disección muestra lo que se retira y lo que se identifica en cada paso', async () => {
    const path = `/api/v1/learning/dissections/${SLUGS.DISSECTION}/`;
    mockApi({ [`GET ${path}` as RouteKey]: () => json(makeLearningDetail('DISSECTION')) });
    renderApp(`/learning/dissections/${SLUGS.DISSECTION}`);

    const step = (
      await screen.findByRole('heading', { name: /^2\.\s*\[FICTICIO\] Retirar el músculo$/ })
    ).parentElement as HTMLElement;
    expect(within(step).getByText('Se retiran en este paso')).toBeInTheDocument();
    expect(
      within(step).getByRole('link', { name: '[FICTICIO] Músculo de ejemplo' }),
    ).toBeInTheDocument();
    expect(within(step).getByText('Identifica')).toBeInTheDocument();
    expect(
      within(step).getByRole('link', { name: '[FICTICIO] Nervio de ejemplo' }),
    ).toBeInTheDocument();
    expect(
      screen.getByText('[FICTICIO] Paso de prueba: NO es un protocolo validado.'),
    ).toBeInTheDocument();
  });

  it('informa si la actividad no existe o el tipo de la dirección no es válido', async () => {
    mockApi({
      [`GET ${LESSON_API}` as RouteKey]: () => apiError(404, 'not_found', 'No encontrado.'),
    });
    const { unmount } = renderApp(LESSON_PATH);
    expect(
      await screen.findByText('Esta actividad no existe o ya no está publicada.'),
    ).toBeInTheDocument();
    unmount();

    renderApp(`/learning/cursos/${SLUGS.LESSON}`);
    expect(
      await screen.findByText('Esta actividad no existe o ya no está publicada.'),
    ).toBeInTheDocument();
  });

  it('con sesión, continúa en el paso guardado, completa y vuelve a empezar', async () => {
    const api = mockApi({
      ...signedIn,
      [`GET ${LESSON_API}` as RouteKey]: () => json(makeLearningDetail()),
      [`GET ${LESSON_PROGRESS}` as RouteKey]: () => json(makeProgress(lesson)),
      [`POST ${LESSON_PROGRESS}complete/` as RouteKey]: () => json(completed(lesson)),
      [`DELETE ${LESSON_PROGRESS}` as RouteKey]: () => json(notStarted(lesson)),
      [HISTORY]: () => json(page([])),
      'GET /api/v1/progress/dashboard/': () => json(makeDashboard()),
    });
    const { user } = renderApp(LESSON_PATH);

    expect(
      await screen.findByRole('link', { name: 'Continuar en el visor 3D (paso 2)' }),
    ).toHaveAttribute('href', `/viewer/${ASSET_ID}?leccion=${SLUGS.LESSON}&paso=2`);
    expect(screen.getByText('En curso · paso 2 de 3')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Marcar como completada' }));
    expect(await screen.findByRole('button', { name: 'Volver a empezar' })).toBeInTheDocument();
    expect(screen.getByText('Completada')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Empezar en el visor 3D' })).toBeInTheDocument();
    expect(api.calls(`POST ${LESSON_PROGRESS}complete/` as RouteKey)).toHaveLength(1);

    await user.click(screen.getByRole('button', { name: 'Volver a empezar' }));
    expect(
      await screen.findByRole('button', { name: 'Marcar como completada' }),
    ).toBeInTheDocument();
    expect(api.calls(`DELETE ${LESSON_PROGRESS}` as RouteKey)).toHaveLength(1);
  });
});

describe('mi progreso (/app/progress)', () => {
  it('sin sesión lleva a iniciar sesión', async () => {
    mockApi();
    const { router } = renderApp('/app/progress');

    expect(await screen.findByRole('heading', { name: 'Iniciar sesión' })).toBeInTheDocument();
    expect(currentPath(router)).toContain('/login');
  });

  it('resume el progreso, sigue la actividad en curso y explica las recomendaciones', async () => {
    mockApi({
      ...signedIn,
      'GET /api/v1/progress/dashboard/': () =>
        json(
          makeDashboard({
            continue: [makeProgress(lesson)],
            totals: {
              LESSON: { available: 1, in_progress: 1, completed: 0 },
              TOUR: { available: 1, in_progress: 0, completed: 0 },
              DISSECTION: { available: 1, in_progress: 0, completed: 1 },
            },
            structures: { seen: 3, studied: 1, mastered: 2 },
            recent: [completed(dissection)],
            recommendations: [{ item: tour, reason: 'SAME_REGION' }],
          }),
        ),
      [HISTORY]: () =>
        json(page([makeProgress(lesson), completed(dissection), makeProgress(null)])),
      'GET /api/v1/progress/structures/': () =>
        json(
          page([
            makeStructureProgress(REFS.muscle, {
              level: 'STUDIED',
              times_studied: 1,
              studied_at: '2026-12-04T10:00:00Z',
            }),
            makeStructureProgress(REFS.nerve),
          ]),
        ),
    });
    renderApp('/app/progress');

    expect(
      await screen.findByRole('heading', { name: 'Mi progreso', level: 1 }),
    ).toBeInTheDocument();
    expect(screen.getByText('1 completada · 0 en curso · 1 publicada')).toBeInTheDocument();
    expect(screen.getByText('Estructuras vistas').nextElementSibling).toHaveTextContent('3');
    expect(screen.getByText('Estructuras dominadas').nextElementSibling).toHaveTextContent('2');
    expect(
      screen.getByRole('link', { name: 'Continuar: [FICTICIO] Lección de ejemplo del brazo' }),
    ).toHaveAttribute('href', `/viewer/${ASSET_ID}?leccion=${SLUGS.LESSON}&paso=2`);
    expect(screen.getByText('De la misma región que tu última actividad')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Completadas recientemente' })).toBeInTheDocument();
    expect(await screen.findByText(/Estudiada · 1 vez/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '[FICTICIO] Nervio de ejemplo' })).toHaveAttribute(
      'href',
      `/atlas/structures/${REFS.nerve.id}`,
    );
    // Una actividad retirada sigue en el historial, sin enlace.
    expect(screen.getByText('Actividad retirada')).toBeInTheDocument();
  });

  it('sin actividad todavía, invita a explorar el catálogo', async () => {
    mockApi({
      ...signedIn,
      'GET /api/v1/progress/dashboard/': () => json(makeDashboard()),
      [HISTORY]: () => json(page([])),
      'GET /api/v1/progress/structures/': () => json(page([])),
    });
    renderApp('/app/progress');

    expect(await screen.findByRole('link', { name: 'Explorar las actividades' })).toHaveAttribute(
      'href',
      '/learning',
    );
    expect(screen.getAllByText('Aún no has empezado ninguna actividad.')).toHaveLength(2);
    expect(screen.queryByRole('heading', { name: 'Continuar' })).not.toBeInTheDocument();
  });
});
