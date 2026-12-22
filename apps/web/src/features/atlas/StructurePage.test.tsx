import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import {
  ATLAS_IDS,
  atlasRegions,
  atlasSystems,
  fictitious,
  makeAsset,
  makeCard,
  makeRelation,
  page,
  related,
} from '../../test/anatomy';
import { apiError, json, mockApi, type RouteKey, sessionFor } from '../../test/api';
import { imageAsset, makeLearningItem } from '../../test/learning';
import { renderApp } from '../../test/render';

const BASE = '/api/v1/anatomy/structures';
const nerveCard = makeCard(ATLAS_IDS.nerve, {
  names: {
    es: {
      preferred: '[FICTICIO] Nervio de ejemplo',
      synonyms: [],
      eponyms: [],
      abbreviations: ['[FICTICIO] NE'],
      obsolete: [],
    },
    en: {
      preferred: '[FICTITIOUS] Example nerve',
      synonyms: [],
      eponyms: [],
      abbreviations: [],
      obsolete: [],
    },
    la: {
      preferred: '[FICTICIO] Nervus exempli',
      synonyms: [],
      eponyms: [],
      abbreviations: [],
      obsolete: [],
    },
  },
  systems: [{ code: 'muscular', is_primary: true }],
  regions: [{ code: 'arm', is_primary: true }],
  details: {
    kind: 'nerve',
    roots: '[FICTICIO] R1-R2',
    fiber_type: 'MIXED',
    trajectory: fictitious('Trayecto de ejemplo.'),
  },
  external_ids: [{ system: 'OTHER', value: 'FIC-001' }],
});
const nerveRelations = [
  makeRelation('INNERVATES', ATLAS_IDS.muscle, { modality: 'MOTOR' }),
  makeRelation('INNERVATES', ATLAS_IDS.muscleB, { modality: 'MOTOR' }),
  makeRelation('INNERVATES', ATLAS_IDS.skin, { modality: 'SENSORY' }),
  makeRelation('BRANCH_OF', ATLAS_IDS.plexus, { category: 'STRUCTURAL' }),
  makeRelation('ADJACENT_TO', ATLAS_IDS.artery, {
    category: 'TOPOGRAPHIC',
    label: { es: 'adyacente a', en: 'adjacent to' },
    direction: 'symmetric',
  }),
];

function structureApi(overrides: Partial<Record<RouteKey, () => Response>> = {}) {
  return mockApi({
    'GET /api/v1/anatomy/systems/': () => json(atlasSystems),
    'GET /api/v1/anatomy/regions/': () => json(atlasRegions),
    [`GET ${BASE}/${ATLAS_IDS.nerve}/` as RouteKey]: () => json(nerveCard),
    [`GET ${BASE}/${ATLAS_IDS.nerve}/relations/` as RouteKey]: () => json(page(nerveRelations)),
    [`GET ${BASE}/${ATLAS_IDS.nerve}/assets/` as RouteKey]: () =>
      json([{ asset: makeAsset(), nodes: [{ node: 'nerve_example_L', laterality: 'LEFT' }] }]),
    'GET /api/v1/learning/items/': () => json(page([])),
    'GET /api/v1/anatomy/assets/': () => json(page([])),
    ...overrides,
  });
}

describe('ficha anatómica completa', () => {
  it('muestra las secciones del nervio, sus relaciones, la terminología y la bibliografía', async () => {
    structureApi();
    renderApp(`/atlas/structures/${ATLAS_IDS.nerve}`);

    expect(
      await screen.findByRole('heading', { name: '[FICTICIO] Nervio de ejemplo', level: 1 }),
    ).toBeInTheDocument();
    expect(document.title).toContain('[FICTICIO] Nervio de ejemplo');
    expect(screen.getByText('[FICTICIO] Nervus exempli')).toBeInTheDocument();
    expect(screen.getByText(/Contenido FICTICIO de prueba/)).toBeInTheDocument();
    expect(screen.getByText('Mixto')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Sistema muscular' })).toHaveAttribute(
      'href',
      '/atlas/systems/muscular',
    );

    // Migas de pan por la región principal.
    const crumbs = screen.getByRole('navigation', { name: 'Ruta de navegación' });
    expect(within(crumbs).getByRole('link', { name: 'Miembro superior' })).toBeInTheDocument();
    expect(within(crumbs).getByRole('link', { name: 'Brazo' })).toHaveAttribute(
      'href',
      '/atlas/regions/arm',
    );

    const course = screen.getByRole('heading', { name: 'Trayecto', level: 2 }).closest('section');
    expect(course).toHaveTextContent('[FICTICIO] Trayecto de ejemplo.');
    const motor = (await screen.findByRole('heading', { name: 'Territorio motor' })).closest(
      'section',
    ) as HTMLElement;
    expect(
      within(motor)
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual(['[FICTICIO] Músculo de ejemplo A', '[FICTICIO] Músculo de ejemplo B']);
    const sensory = screen
      .getByRole('heading', { name: 'Territorio sensitivo' })
      .closest('section');
    expect(sensory).toHaveTextContent('[FICTICIO] Piel de ejemplo');
    const plexuses = screen.getByRole('heading', { name: 'Plexos' }).closest('section');
    expect(plexuses).toHaveTextContent('[FICTICIO] Plexo de ejemplo');
    // Sección del tipo sin datos publicados.
    expect(screen.getByRole('heading', { name: 'Ramas' }).closest('section')).toHaveTextContent(
      'Sin datos publicados.',
    );
    // Las lesiones relacionadas usan la aplicación clínica (no se repite).
    expect(screen.getByRole('heading', { name: 'Lesiones relacionadas' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Aplicación clínica' })).toBeNull();

    const relations = screen.getByRole('heading', { name: 'Relaciones', level: 2 })
      .parentElement as HTMLElement;
    expect(within(relations).getByText('Topográfica')).toBeInTheDocument();
    expect(within(relations).getByText('adyacente a')).toBeInTheDocument();
    expect(
      within(relations).getByRole('link', { name: '[FICTICIO] Arteria de ejemplo' }),
    ).toHaveAttribute('href', `/atlas/structures/${ATLAS_IDS.artery}`);

    expect(screen.getByText('[FICTICIO] NE')).toBeInTheDocument();
    expect(screen.getByText('Otro FIC-001')).toBeInTheDocument();
    const bibliography = screen.getByRole('heading', { name: 'Bibliografía' })
      .parentElement as HTMLElement;
    expect(within(bibliography).getByText(/Manual de ejemplo para desarrollo/)).toBeInTheDocument();
    expect(within(bibliography).getByRole('link', { name: 'Abrir la fuente' })).toHaveAttribute(
      'href',
      'https://example.com/manual-ficticio',
    );

    expect(
      await screen.findByRole('link', {
        name: 'Ver en el modelo 3D: [FICTICIO] Modelo de ejemplo del brazo',
      }),
    ).toHaveAttribute('href', `/viewer/${ATLAS_IDS.asset}?estructura=${ATLAS_IDS.nerve}`);
  });

  it('músculo: origen con su accidente, acción y compartimento desde la jerarquía', async () => {
    const card = makeCard(ATLAS_IDS.muscle, {
      details: { kind: 'muscle', action: fictitious('Acción de ejemplo A.') },
      parents: [{ ...related(ATLAS_IDS.compartment), hierarchy_type: 'PART_OF' }],
    });
    structureApi({
      [`GET ${BASE}/${ATLAS_IDS.muscle}/` as RouteKey]: () => json(card),
      [`GET ${BASE}/${ATLAS_IDS.muscle}/relations/` as RouteKey]: () =>
        json(
          page([
            makeRelation('ORIGINATES_FROM', ATLAS_IDS.boneA, {
              related_landmark: {
                id: 'l1',
                type: 'PROCESS',
                name: { es: '[FICTICIO] Accidente de ejemplo', en: '', la: '' },
              },
            }),
            makeRelation('INNERVATED_BY', ATLAS_IDS.nerve, { modality: 'MOTOR' }),
          ]),
        ),
      [`GET ${BASE}/${ATLAS_IDS.muscle}/assets/` as RouteKey]: () => json([]),
    });
    renderApp(`/atlas/structures/${ATLAS_IDS.muscle}`);

    const origin = (await screen.findByRole('heading', { name: 'Origen' })).closest('section');
    expect(origin).toHaveTextContent('[FICTICIO] Hueso de ejemplo A');
    expect(origin).toHaveTextContent('en [FICTICIO] Accidente de ejemplo');
    const innervation = screen.getByRole('heading', { name: 'Inervación' }).closest('section');
    expect(innervation).toHaveTextContent('[FICTICIO] Nervio de ejemplo (motora)');
    expect(screen.getByText('[FICTICIO] Acción de ejemplo A.')).toBeInTheDocument();
    const compartment = screen.getByRole('heading', { name: 'Compartimento' }).closest('section');
    expect(compartment).toHaveTextContent('[FICTICIO] Compartimento de ejemplo');
    expect(screen.queryByRole('heading', { name: 'Jerarquía' })).toBeNull();
    expect(screen.getByRole('heading', { name: 'Aplicación clínica' })).toBeInTheDocument();
    expect(
      await screen.findByText('Esta estructura todavía no aparece en ningún modelo 3D publicado.'),
    ).toBeInTheDocument();
  });

  it('contenido real: avisa de la revisión académica pendiente y de las relaciones sin revisar', async () => {
    const pending = { status: 'PENDING', reviewed_at: null } as const;
    structureApi({
      [`GET ${BASE}/${ATLAS_IDS.nerve}/` as RouteKey]: () =>
        json({ ...nerveCard, is_fictitious: false, academic_review: pending }),
      [`GET ${BASE}/${ATLAS_IDS.nerve}/relations/` as RouteKey]: () =>
        json(
          page([
            { ...nerveRelations[0]!, is_fictitious: false, academic_review: pending },
            {
              ...nerveRelations[1]!,
              is_fictitious: false,
              academic_review: { status: 'APPROVED', reviewed_at: '2026-12-13T10:00:00Z' },
            },
            nerveRelations[2]!,
          ]),
        ),
    });
    renderApp(`/atlas/structures/${ATLAS_IDS.nerve}`);

    expect(
      await screen.findByText(
        'Pendiente de revisión académica: un revisor académico todavía no ha validado esta versión.',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Contenido FICTICIO de prueba/)).toBeNull();
    expect(
      await screen.findByText('Relaciones de esta ficha pendientes de revisión académica: 1 de 2.'),
    ).toBeInTheDocument();
  });

  it('una estructura no publicada se explica', async () => {
    structureApi({
      [`GET ${BASE}/${ATLAS_IDS.plexus}/` as RouteKey]: () =>
        apiError(404, 'not_found', 'No encontrado.'),
      [`GET ${BASE}/${ATLAS_IDS.plexus}/relations/` as RouteKey]: () =>
        apiError(404, 'not_found', 'No encontrado.'),
    });
    renderApp(`/atlas/structures/${ATLAS_IDS.plexus}`);
    expect(
      await screen.findByText('Esta estructura no existe o ya no está publicada.'),
    ).toBeInTheDocument();
  });

  it('para reportar un error hay que iniciar sesión', async () => {
    structureApi();
    renderApp(`/atlas/structures/${ATLAS_IDS.nerve}`);
    const report = await screen.findByRole('region', { name: 'Reportar un error' });
    const login = within(report).getByRole('link', { name: 'Iniciar sesión' });
    expect(login.getAttribute('href')).toBe(
      `/login?next=${encodeURIComponent(`/atlas/structures/${ATLAS_IDS.nerve}`)}`,
    );
  });

  it('con sesión, el reporte llega a la API y se confirma', async () => {
    const api = structureApi({
      'POST /api/v1/auth/refresh/': () => json(sessionFor()),
      'POST /api/v1/anatomy/reports/': () =>
        json(
          { id: 'r1', category: 'TERMINOLOGY', message: 'x', status: 'OPEN', created_at: '' },
          201,
        ),
    });
    const { user } = renderApp(`/atlas/structures/${ATLAS_IDS.nerve}`);
    const message = await screen.findByLabelText('Qué has encontrado');
    const submit = screen.getByRole('button', { name: 'Enviar el reporte' });
    expect(submit).toBeDisabled();
    await user.selectOptions(screen.getByLabelText('Categoría'), 'TERMINOLOGY');
    await user.type(message, 'El nombre latino tiene una errata.');
    await user.click(submit);

    expect(
      await screen.findByText(
        'Gracias: tu reporte se ha registrado y lo revisará el equipo editorial.',
      ),
    ).toBeInTheDocument();
    const [request] = api.calls('POST /api/v1/anatomy/reports/');
    expect(await request?.json()).toEqual({
      target_type: 'STRUCTURE',
      target_id: ATLAS_IDS.nerve,
      category: 'TERMINOLOGY',
      message: 'El nombre latino tiene una errata.',
    });
  });

  it('muestra los errores de validación del reporte', async () => {
    structureApi({
      'POST /api/v1/auth/refresh/': () => json(sessionFor()),
      'POST /api/v1/anatomy/reports/': () =>
        apiError(400, 'validation_error', 'Datos no válidos.', {
          message: ['Describe el problema que has encontrado.'],
        }),
    });
    const { user } = renderApp(`/atlas/structures/${ATLAS_IDS.nerve}`);
    await user.type(await screen.findByLabelText('Qué has encontrado'), '   x');
    await user.click(screen.getByRole('button', { name: 'Enviar el reporte' }));
    expect(await screen.findByText('Describe el problema que has encontrado.')).toBeInTheDocument();
    expect(screen.getByLabelText('Qué has encontrado')).toHaveAttribute('aria-invalid', 'true');
  });

  it('«Aprende más» enlaza las actividades y las imágenes de la estructura', async () => {
    const api = structureApi({
      'GET /api/v1/learning/items/': () => json(page([makeLearningItem('TOUR')])),
      'GET /api/v1/anatomy/assets/': () => json(page([imageAsset])),
    });
    renderApp(`/atlas/structures/${ATLAS_IDS.nerve}`);

    const related = await screen.findByRole('region', { name: 'Aprende más' });
    expect(
      await within(related).findByRole('link', {
        name: '[FICTICIO] Recorrido de ejemplo del nervio',
      }),
    ).toHaveAttribute('href', '/learning/tours/ficticio-recorrido-nervio');
    expect(
      await within(related).findByRole('img', {
        name: '[FICTICIO] Esquema de rectángulos de colores',
      }),
    ).toBeInTheDocument();
    const activities = new URL(api.calls('GET /api/v1/learning/items/')[0]?.url ?? 'http://x');
    expect(activities.searchParams.get('structure')).toBe(ATLAS_IDS.nerve);
    const images = new URL(api.calls('GET /api/v1/anatomy/assets/')[0]?.url ?? 'http://x');
    expect(images.searchParams.get('type')).toBe('IMAGE');
    expect(images.searchParams.get('structure')).toBe(ATLAS_IDS.nerve);
  });

  it('sin actividades ni imágenes, lo dice sin mostrar secciones vacías', async () => {
    structureApi();
    renderApp(`/atlas/structures/${ATLAS_IDS.nerve}`);

    const related = await screen.findByRole('region', { name: 'Aprende más' });
    expect(
      await within(related).findByText(
        'Todavía no hay actividades publicadas con esta estructura.',
      ),
    ).toBeInTheDocument();
    expect(within(related).queryByRole('heading', { name: 'Imágenes' })).not.toBeInTheDocument();
  });
});
