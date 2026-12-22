import { screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { page } from '../../test/anatomy';
import { makeAttempt, makeStatistics } from '../../test/assessments';
import { json, mockApi, sessionFor, testUser } from '../../test/api';
import {
  makeCheckoutSession,
  makeMyPlan,
  makePlans,
  makePlusPlan,
  SESSION_ID,
} from '../../test/billing';
import {
  COURSE_ID,
  INSTITUTION_ID,
  makeCourseDetail,
  makeInstitution,
  makeProgress,
} from '../../test/courses';
import { makeLearningDetail, makeLearningItem, SLUGS } from '../../test/learning';
import { currentPath, renderApp } from '../../test/render';
import { checkoutTarget } from './api';

const signedIn = {
  'POST /api/v1/auth/refresh/': () => json(sessionFor()),
  'GET /api/v1/users/me/': () => json(testUser),
};
const BILLING = '/api/v1/billing';

async function bodyOf(request: Request | undefined): Promise<unknown> {
  return request ? await request.json() : undefined;
}

describe('planes (/plans)', () => {
  it('muestra los tres planes sin precio y pide iniciar sesión para Plus', async () => {
    mockApi({ [`GET ${BILLING}/plans/`]: () => json(makePlans()) });
    renderApp('/plans');

    expect(await screen.findByRole('heading', { name: 'Planes', level: 1 })).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Plus', level: 2 })).toBeInTheDocument();
    expect(screen.getAllByText('Precio por definir')).toHaveLength(2);
    expect(screen.getByText(/pagos son SIMULADOS/)).toBeInTheDocument();
    const plus = screen.getByRole('list', { name: 'Plus' });
    expect(within(plus).getByText('Contenido complementario')).toBeInTheDocument();
    expect(within(plus).getAllByText('Próximamente')).toHaveLength(4);
    expect(screen.getByRole('link', { name: 'Inicia sesión para hacerte Plus' })).toHaveAttribute(
      'href',
      '/login?next=%2Fplans',
    );
    expect(screen.getByRole('link', { name: 'Crear una cuenta gratis' })).toBeInTheDocument();
    expect(screen.getByText(/contratan Institution con el equipo/)).toBeInTheDocument();
  });

  it('con sesión empieza el pago y lleva a la página del proveedor', async () => {
    const api = mockApi({
      ...signedIn,
      [`GET ${BILLING}/plans/`]: () => json(makePlans()),
      [`GET ${BILLING}/me/`]: () => json(makeMyPlan()),
      [`POST ${BILLING}/checkout/`]: () => json(makeCheckoutSession(), 201),
      [`GET ${BILLING}/simulated/checkout/${SESSION_ID}/`]: () => json(makeCheckoutSession()),
    });
    const { user, router } = renderApp('/plans');

    expect(await screen.findByText('Tu plan actual')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Hazte Plus' }));

    await waitFor(() => expect(currentPath(router)).toBe(`/billing/simulated/${SESSION_ID}`));
    expect(await bodyOf(api.calls(`POST ${BILLING}/checkout/`)[0])).toEqual({ plan: 'PLUS' });
    expect(await screen.findByText(/\[SIMULACIÓN\] Entorno de desarrollo/)).toBeInTheDocument();
    // El aviso se pinta al momento; los datos del pago llegan después.
    expect(await screen.findByText('Plan: Plus')).toBeInTheDocument();
  });

  it('sin cobro activado lo explica y avisa de un pago cancelado', async () => {
    mockApi({ [`GET ${BILLING}/plans/`]: () => json(makePlans(false)) });
    renderApp('/plans?pago=cancelado');

    expect(await screen.findByText('Los pagos aún no están disponibles.')).toBeInTheDocument();
    expect(screen.getByText('Has cancelado el pago: no se ha cobrado nada.')).toBeInTheDocument();
    expect(screen.queryByText(/pagos son SIMULADOS/)).not.toBeInTheDocument();
  });
});

describe('pago simulado (/billing/simulated/:id)', () => {
  it('un pago correcto activa Plus y lo confirma en «Mi plan»', async () => {
    let plan = makeMyPlan();
    const api = mockApi({
      ...signedIn,
      [`GET ${BILLING}/simulated/checkout/${SESSION_ID}/`]: () => json(makeCheckoutSession()),
      [`POST ${BILLING}/simulated/checkout/${SESSION_ID}/complete/`]: () => {
        plan = makePlusPlan();
        return json(makeCheckoutSession({ status: 'COMPLETED' }));
      },
      [`GET ${BILLING}/me/`]: () => json(plan),
    });
    const { user, router } = renderApp(`/billing/simulated/${SESSION_ID}`);

    await user.click(await screen.findByRole('button', { name: 'Simular un pago correcto' }));

    await waitFor(() => expect(currentPath(router)).toBe('/app/subscription?pago=ok'));
    expect(await screen.findByText('Pago confirmado: ya tienes Plus.')).toBeInTheDocument();
    expect(await screen.findByTestId('my-plan')).toHaveTextContent('Plus');
    expect(screen.getByText('Tu suscripción')).toBeInTheDocument();
    expect(screen.getByText(/Se renueva el/)).toBeInTheDocument();
    expect(
      await bodyOf(api.calls(`POST ${BILLING}/simulated/checkout/${SESSION_ID}/complete/`)[0]),
    ).toEqual({ outcome: 'paid' });
  });

  it('un pago rechazado lo dice y uno cancelado vuelve a los planes', async () => {
    mockApi({
      ...signedIn,
      [`GET ${BILLING}/simulated/checkout/${SESSION_ID}/`]: () => json(makeCheckoutSession()),
      [`POST ${BILLING}/simulated/checkout/${SESSION_ID}/complete/`]: () =>
        json(makeCheckoutSession({ status: 'FAILED' })),
      [`GET ${BILLING}/me/`]: () => json(makeMyPlan()),
    });
    const { user } = renderApp(`/billing/simulated/${SESSION_ID}`);

    await user.click(await screen.findByRole('button', { name: 'Simular un pago rechazado' }));
    expect(
      await screen.findByText('Pago rechazado (simulado): no tienes Plus.'),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Simular un pago correcto' }),
    ).not.toBeInTheDocument();
  });

  it('cancelar vuelve a los planes y un pago cerrado no se repite', async () => {
    let status: 'OPEN' | 'CANCELED' = 'OPEN';
    mockApi({
      ...signedIn,
      [`GET ${BILLING}/simulated/checkout/${SESSION_ID}/`]: () =>
        json(makeCheckoutSession({ status })),
      [`POST ${BILLING}/simulated/checkout/${SESSION_ID}/complete/`]: () => {
        status = 'CANCELED';
        return json(makeCheckoutSession({ status }));
      },
      [`GET ${BILLING}/plans/`]: () => json(makePlans()),
      [`GET ${BILLING}/me/`]: () => json(makeMyPlan()),
    });
    const { user, router } = renderApp(`/billing/simulated/${SESSION_ID}`);

    await user.click(await screen.findByRole('button', { name: 'Cancelar' }));
    await waitFor(() => expect(currentPath(router)).toBe('/plans?pago=cancelado'));
    // Se espera a que se pinte la página de los planes: la del pago, ya cerrada, puede seguir
    // en pantalla un instante tras cambiar la dirección.
    expect(
      await screen.findByText('Has cancelado el pago: no se ha cobrado nada.'),
    ).toBeInTheDocument();

    await router.navigate(`/billing/simulated/${SESSION_ID}`);
    await waitFor(() =>
      expect(screen.getByText('Este pago ya no está abierto.')).toBeInTheDocument(),
    );
    expect(screen.queryByRole('button', { name: 'Cancelar' })).not.toBeInTheDocument();
  });
});

describe('mi plan (/app/subscription)', () => {
  it('cancela Plus al final del periodo y lo mantiene', async () => {
    const api = mockApi({
      ...signedIn,
      [`GET ${BILLING}/me/`]: () => json(makePlusPlan()),
      [`POST ${BILLING}/subscription/cancel/`]: () =>
        json(
          makePlusPlan({
            subscription: { ...makePlusPlan().subscription!, cancel_at_period_end: true },
          }),
        ),
      [`POST ${BILLING}/subscription/resume/`]: () => json(makePlusPlan()),
    });
    const { user } = renderApp('/app/subscription');

    await user.click(await screen.findByRole('button', { name: 'Cancelar Plus' }));
    expect(screen.getByText(/Seguirás con Plus hasta el final/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Sí, continuar' }));
    expect(await screen.findByText(/Termina el/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Mantener Plus' }));
    await waitFor(() => expect(api.calls(`POST ${BILLING}/subscription/resume/`)).toHaveLength(1));
    expect(await screen.findByText(/Se renueva el/)).toBeInTheDocument();
  });

  it('explica el Plus incluido por la institución', async () => {
    const plan = makePlusPlan({
      source: 'INSTITUTION',
      subscription: null,
      institutions: [
        {
          id: INSTITUTION_ID,
          name: '[FICTICIO] Universidad de Ejemplo',
          license: { starts_on: '2026-12-01', ends_on: null, includes_plus: true },
        },
      ],
    });
    mockApi({ ...signedIn, [`GET ${BILLING}/me/`]: () => json(plan) });
    renderApp('/app/subscription');

    expect(
      await screen.findByText('Plus incluido por: [FICTICIO] Universidad de Ejemplo'),
    ).toBeInTheDocument();
    expect(screen.getByText('Incluido en la licencia de tu institución')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Cancelar Plus' })).not.toBeInTheDocument();
  });

  it('el Plus concedido no se cancela desde aquí', async () => {
    const plan = makePlusPlan({
      source: 'MANUAL',
      subscription: {
        ...makePlusPlan().subscription!,
        provider: 'manual',
        current_period_end: null,
        access_until: null,
      },
    });
    mockApi({ ...signedIn, [`GET ${BILLING}/me/`]: () => json(plan) });
    renderApp('/app/subscription');

    expect(await screen.findByText(/lo concedió la plataforma/)).toBeInTheDocument();
    expect(screen.getByText('Sin fecha de fin')).toBeInTheDocument();
  });

  it('avisa del cobro fallido y de la gracia', async () => {
    const plan = makePlusPlan({
      subscription: {
        ...makePlusPlan().subscription!,
        status: 'PAST_DUE',
        access_until: '2027-01-28T10:00:00Z',
      },
    });
    mockApi({ ...signedIn, [`GET ${BILLING}/me/`]: () => json(plan) });
    renderApp('/app/subscription');

    expect(await screen.findByText(/El último cobro falló/)).toBeInTheDocument();
    expect(screen.getByText(/Acceso hasta el/)).toBeInTheDocument();
  });

  it('con el plan Free enlaza con los planes', async () => {
    mockApi({ ...signedIn, [`GET ${BILLING}/me/`]: () => json(makeMyPlan()) });
    renderApp('/app/subscription');

    expect(await screen.findByTestId('my-plan')).toHaveTextContent('Free');
    expect(screen.getByRole('link', { name: 'Ver los planes' })).toHaveAttribute('href', '/plans');
    expect(screen.getByText('✓ Búsqueda')).toBeInTheDocument();
  });
});

describe('contenido Plus bloqueado', () => {
  it('la actividad Plus sin el plan muestra la muestra y enlaza con los planes', async () => {
    const locked = makeLearningDetail('LESSON', {
      access: 'PLUS',
      locked: true,
      steps: [],
      objectives: null,
    });
    mockApi({
      [`GET /api/v1/learning/lessons/${SLUGS.LESSON}/`]: () => json(locked),
      'GET /api/v1/learning/items/': () =>
        json(page([makeLearningItem('LESSON', { access: 'PLUS', locked: true })])),
    });
    const { router } = renderApp(`/learning/lessons/${SLUGS.LESSON}`);

    expect(await screen.findByText('Del plan Plus')).toBeInTheDocument();
    expect(
      screen.getByText(/Sus fichas y su modelo 3D siguen siendo gratuitos/),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ver los planes' })).toHaveAttribute('href', '/plans');
    expect(
      screen.getByRole('heading', { name: 'Estructuras clave (fichas gratuitas)' }),
    ).toBeInTheDocument();

    // En el catálogo, la tarjeta de la actividad lleva la marca Plus.
    await router.navigate('/learning');
    await screen.findByRole('heading', { name: 'Aprendizaje', level: 1 });
    const card = (
      await screen.findByRole('link', { name: '[FICTICIO] Lección de ejemplo del brazo' })
    ).closest('article');
    expect(card).not.toBeNull();
    expect(within(card as HTMLElement).getByText('Plus')).toBeInTheDocument();
  });

  it('al recargar con sesión, la actividad se pide con el token y llega entera', async () => {
    // El servidor decide por el token: sin él, la muestra; con él (y Plus), la actividad entera.
    const api = mockApi({
      ...signedIn,
      [`GET /api/v1/learning/lessons/${SLUGS.LESSON}/`]: (request: Request) =>
        json(
          request.headers.get('Authorization')
            ? makeLearningDetail('LESSON', { access: 'PLUS' })
            : makeLearningDetail('LESSON', {
                access: 'PLUS',
                locked: true,
                steps: [],
                objectives: null,
              }),
        ),
      [`GET /api/v1/progress/activities/lessons/${SLUGS.LESSON}/`]: () =>
        json({ detail: 'No encontrado' }, 404),
    });
    renderApp(`/learning/lessons/${SLUGS.LESSON}`);

    expect(await screen.findByRole('heading', { name: 'Pasos' })).toBeInTheDocument();
    expect(screen.queryByText('Del plan Plus')).not.toBeInTheDocument();
    const requests = api.calls(`GET /api/v1/learning/lessons/${SLUGS.LESSON}/`);
    expect(requests.length).toBeGreaterThan(0);
    expect(requests.every((request) => request.headers.has('Authorization'))).toBe(true);
  });

  it('las estadísticas avanzadas sin Plus se sustituyen por el aviso', async () => {
    mockApi({
      ...signedIn,
      'GET /api/v1/assessments/statistics/': () =>
        json(
          makeStatistics({
            advanced_locked: true,
            by_system: [],
            by_region: [],
            frequent_errors: [],
          }),
        ),
      'GET /api/v1/assessments/attempts/': () => json(page([makeAttempt()])),
    });
    renderApp('/evaluations/statistics');

    expect(
      await screen.findByText(/Las estadísticas por sistema, por región y los errores frecuentes/),
    ).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Por sistema' })).not.toBeInTheDocument();
  });
});

describe('licencia institucional', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('la administración ve la licencia y descarga el informe', async () => {
    const created = vi.fn(() => 'blob:informe');
    vi.spyOn(URL, 'createObjectURL').mockImplementation(created);
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    mockApi({
      ...signedIn,
      [`GET /api/v1/institutions/${INSTITUTION_ID}/`]: () =>
        json(
          makeInstitution({
            my_roles: ['INSTITUTION_ADMIN'],
            license: {
              starts_on: '2026-12-01',
              ends_on: '2027-07-31',
              max_students: 100,
              max_teachers: null,
              students: 12,
              teachers: 2,
              includes_plus: true,
            },
          }),
        ),
      [`GET /api/v1/institutions/${INSTITUTION_ID}/statistics/`]: () =>
        json({
          members: { STUDENT: 12, TEACHER: 2, INSTITUTION_ADMIN: 1 },
          courses: { DRAFT: 0, ACTIVE: 1, ARCHIVED: 0 },
          students_enrolled: 12,
          students_active: 9,
          active_days: 30,
          per_course: [],
        }),
      [`GET /api/v1/institutions/${INSTITUTION_ID}/report.csv`]: () =>
        new Response('\ufeffCurso,Estado\n', { headers: { 'Content-Type': 'text/csv' } }),
    });
    const { user } = renderApp(`/app/institutions/${INSTITUTION_ID}?seccion=statistics`);

    const license = await screen.findByRole('region', { name: 'Licencia Institution' });
    expect(within(license).getByText(/Vigente desde el .* hasta el/)).toBeInTheDocument();
    expect(
      within(license).getByText('Estudiantes: 12 de 100 · Docentes: 2 (sin límite)'),
    ).toBeInTheDocument();
    expect(within(license).getByText(/Incluye Plus/)).toBeInTheDocument();

    await user.click(await screen.findByRole('button', { name: 'Descargar el informe (CSV)' }));
    await waitFor(() => expect(created).toHaveBeenCalledTimes(1));
  });

  it('sin licencia vigente avisa del modo de solo lectura', async () => {
    mockApi({
      ...signedIn,
      [`GET /api/v1/institutions/${INSTITUTION_ID}/`]: () =>
        json(makeInstitution({ my_roles: ['INSTITUTION_ADMIN'], licensed: false })),
      [`GET /api/v1/institutions/${INSTITUTION_ID}/members/`]: () => json(page([])),
      [`GET /api/v1/courses/${COURSE_ID}/`]: () => json(makeCourseDetail({ licensed: false })),
      [`GET /api/v1/courses/${COURSE_ID}/progress/`]: () => json(makeProgress()),
    });
    const { router } = renderApp(`/app/institutions/${INSTITUTION_ID}`);

    expect(await screen.findByText(/está en solo lectura/)).toBeInTheDocument();
    await router.navigate(`/app/courses/${COURSE_ID}`);
    expect(
      await screen.findByRole('heading', {
        name: '[FICTICIO] Anatomía del miembro superior',
        level: 1,
      }),
    ).toBeInTheDocument();
    expect(screen.getByText(/está en solo lectura/)).toBeInTheDocument();
  });
});

describe('dirección del pago', () => {
  it('el simulado es interno; uno externo solo si es http(s)', () => {
    expect(checkoutTarget({ id: 'abc', provider: 'simulated', url: 'http://otro/x' })).toEqual({
      internal: '/billing/simulated/abc',
    });
    expect(
      checkoutTarget({ id: 'x', provider: 'stripe', url: 'https://pagos.example.com/c/xyz' }),
    ).toEqual({ external: 'https://pagos.example.com/c/xyz' });
    expect(
      checkoutTarget({ id: 'x', provider: 'stripe', url: `${window.location.origin}/app?a=1` }),
    ).toEqual({ internal: '/app?a=1' });
    expect(checkoutTarget({ id: 'x', provider: 'stripe', url: 'javascript:alert(1)' })).toBeNull();
    expect(checkoutTarget({ id: 'x', provider: 'stripe', url: 'http://[' })).toBeNull();
  });

  it('una dirección de pago no válida no se abre', async () => {
    mockApi({
      ...signedIn,
      [`GET ${BILLING}/plans/`]: () => json(makePlans()),
      [`GET ${BILLING}/me/`]: () => json(makeMyPlan()),
      [`POST ${BILLING}/checkout/`]: () =>
        json(makeCheckoutSession({ provider: 'otro', url: 'javascript:alert(1)' }), 201),
    });
    const { user, router } = renderApp('/plans');

    await user.click(await screen.findByRole('button', { name: 'Hazte Plus' }));
    expect(await screen.findByText('Los pagos aún no están disponibles.')).toBeInTheDocument();
    expect(currentPath(router)).toBe('/plans');
  });
});
