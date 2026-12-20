import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { page } from '../../test/anatomy';
import {
  ATTEMPT_ID,
  makeAssessment,
  makeAttempt,
  makeFeedback,
  makeItem,
  makeStatistics,
  MODEL_ID,
  OTHER_ID,
  STRUCTURE_ID,
} from '../../test/assessments';
import { apiError, json, mockApi, sessionFor, testUser } from '../../test/api';
import { currentPath, renderApp } from '../../test/render';
import { testRegions, testSystems } from '../../test/viewer';
import type { QuizViewerProps } from './components/QuizViewer';

// El visor real necesita WebGL: aquí basta con un doble que permite señalar una estructura.
vi.mock('./components/LazyQuizViewer', () => ({
  LazyQuizViewer: (props: QuizViewerProps) => (
    <div data-testid="quiz-viewer" data-highlight={props.highlight.join(',')}>
      <button type="button" onClick={() => props.onPick('c0000000-0000-4000-8000-0000000000c1')}>
        señalar en el modelo
      </button>
    </div>
  ),
}));

const ATTEMPT_API = `/api/v1/assessments/attempts/${ATTEMPT_ID}/`;
const signedIn = {
  'POST /api/v1/auth/refresh/': () => json(sessionFor()),
  'GET /api/v1/users/me/': () => json(testUser),
};
const catalogs = {
  'GET /api/v1/anatomy/systems/': () => json(testSystems),
  'GET /api/v1/anatomy/regions/': () => json(testRegions),
  'GET /api/v1/anatomy/assets/': () =>
    json(page([{ id: MODEL_ID, title: '[FICTICIO] Modelo de ejemplo del brazo' }])),
};

describe('laboratorio de evaluación (/evaluations)', () => {
  it('muestra las evaluaciones publicadas y pide sesión para hacerlas', async () => {
    mockApi({ 'GET /api/v1/assessments/': () => json(page([makeAssessment()])) });
    renderApp('/evaluations');

    expect(
      await screen.findByRole('heading', { name: 'Laboratorio de evaluación', level: 1 }),
    ).toBeInTheDocument();
    expect(await screen.findByText('[FICTICIO] Spotter de ejemplo')).toBeInTheDocument();
    expect(
      screen.getByText('Examen · 4 preguntas · 10 min · 45 s por estación · Aprobado con el 50 %'),
    ).toBeInTheDocument();
    expect(screen.getByText(/Inicia sesión para hacer evaluaciones/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Empezar/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Práctica libre' })).not.toBeInTheDocument();
  });

  it('empieza una práctica libre con los ajustes elegidos', async () => {
    const api = mockApi({
      ...signedIn,
      ...catalogs,
      'GET /api/v1/assessments/': () => json(page([])),
      'POST /api/v1/assessments/attempts/': () => json(makeAttempt(), 201),
      [`GET ${ATTEMPT_API}`]: () => json(makeAttempt()),
    });
    const { user, router } = renderApp('/evaluations');

    await user.click(await screen.findByRole('checkbox', { name: /Relaciones anatómicas/ }));
    await user.click(screen.getByRole('checkbox', { name: /^Spotter/ }));
    await user.click(screen.getByRole('button', { name: 'Empezar la práctica' }));
    expect(
      await screen.findByText('Elige un modelo 3D para las preguntas 3D.'),
    ).toBeInTheDocument();
    await user.selectOptions(
      screen.getByRole('combobox', { name: /Modelo 3D/ }),
      '[FICTICIO] Modelo de ejemplo del brazo',
    );
    await user.click(screen.getByRole('checkbox', { name: 'Brazo' }));
    await user.click(screen.getByRole('button', { name: 'Empezar la práctica' }));

    await waitFor(() => expect(currentPath(router)).toBe(`/evaluations/attempts/${ATTEMPT_ID}`));
    const body: unknown = await api.calls('POST /api/v1/assessments/attempts/')[0]?.json();
    expect(body).toEqual({
      practice: {
        kinds: ['SYSTEM', 'REGION', 'SPOTTER'],
        system_codes: [],
        region_codes: ['arm'],
        asset: MODEL_ID,
        question_count: 10,
        mode: 'PRACTICE',
        time_limit_minutes: null,
        station_seconds: null,
        fictitious: false,
      },
    });
  });

  it('avisa si no hay contenido suficiente para las preguntas', async () => {
    mockApi({
      ...signedIn,
      ...catalogs,
      'GET /api/v1/assessments/': () => json(page([makeAssessment()])),
      'POST /api/v1/assessments/attempts/': () =>
        apiError(
          400,
          'not_enough_content',
          'No hay suficiente contenido publicado para generar preguntas con estos ajustes.',
        ),
    });
    const { user } = renderApp('/evaluations');

    await user.click(
      await screen.findByRole('button', { name: 'Empezar: [FICTICIO] Spotter de ejemplo' }),
    );

    expect(await screen.findByText(/No hay suficiente contenido publicado/)).toBeInTheDocument();
  });
});

describe('intento (/evaluations/attempts/:id)', () => {
  it('en práctica corrige cada respuesta con su explicación, fichas y fuentes', async () => {
    const answered = makeItem({
      answer: { option: 'b' },
      answered_at: '2026-12-20T10:01:00Z',
      feedback: makeFeedback(),
    });
    const api = mockApi({
      ...signedIn,
      [`GET ${ATTEMPT_API}`]: () => json(makeAttempt()),
      [`PUT ${ATTEMPT_API}items/0/answer/`]: () => json(answered),
    });
    const { user } = renderApp(`/evaluations/attempts/${ATTEMPT_ID}`);

    expect(
      await screen.findByRole('heading', {
        name: '¿A qué sistema pertenece «[FICTICIO] Hueso A»?',
      }),
    ).toBeInTheDocument();
    expect(screen.getByText('Datos pendientes de revisión académica')).toBeInTheDocument();
    const respond = screen.getByRole('button', { name: 'Responder' });
    expect(respond).toBeDisabled();
    await user.click(screen.getByRole('radio', { name: 'Sistema óseo' }));
    await user.click(respond);

    const feedback = await screen.findByTestId('question-feedback');
    expect(within(feedback).getByText('Correcto')).toBeInTheDocument();
    expect(within(feedback).getByText('Respuesta correcta: Sistema óseo')).toBeInTheDocument();
    expect(within(feedback).getByRole('link', { name: '[FICTICIO] Hueso A' })).toHaveAttribute(
      'href',
      `/atlas/structures/${STRUCTURE_ID}`,
    );
    expect(within(feedback).getByText(/p\. 1/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Responder' })).not.toBeInTheDocument();
    expect(await api.calls(`PUT ${ATTEMPT_API}items/0/answer/`)[0]?.json()).toEqual({
      option: 'b',
    });
    expect(screen.getByText(/1 contestada/)).toBeInTheDocument();
  });

  it('identifica en el modelo y escribe el nombre en el spotter', async () => {
    const attempt = makeAttempt({
      asset: { id: MODEL_ID, title: '[FICTICIO] Modelo', version: '1.0.0' },
      items: [
        makeItem({
          kind: 'IDENTIFY_3D',
          prompt: { es: 'Señala «[FICTICIO] Hueso A» en el modelo 3D.', en: '' },
          options: [],
        }),
        makeItem({
          position: 1,
          kind: 'SPOTTER',
          prompt: { es: '¿Qué estructura está resaltada en el modelo?', en: '' },
          options: [],
          highlight: [OTHER_ID],
        }),
      ],
    });
    const api = mockApi({
      ...signedIn,
      [`GET ${ATTEMPT_API}`]: () => json(attempt),
      [`PUT ${ATTEMPT_API}items/0/answer/`]: () =>
        json({
          ...attempt.items[0],
          answer: { structure_id: STRUCTURE_ID },
          answered_at: '2026-12-20T10:01:00Z',
          feedback: makeFeedback({ correct_options: [] }),
        }),
      [`PUT ${ATTEMPT_API}items/1/answer/`]: () =>
        json({
          ...attempt.items[1],
          answer: { text: 'hueso b' },
          answered_at: '2026-12-20T10:02:00Z',
          feedback: makeFeedback({
            is_correct: false,
            correct_options: [],
            structures: [
              { id: OTHER_ID, code: 'AL-000002', name: { es: 'Hueso B', en: 'Bone B' } },
            ],
            accepted_names: { es: ['Hueso B'], en: ['Bone B'] },
          }),
        }),
    });
    const { user } = renderApp(`/evaluations/attempts/${ATTEMPT_ID}`);

    expect(await screen.findByText('Aún no has señalado ninguna estructura.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'señalar en el modelo' }));
    expect(screen.getByText('Estructura señalada en el modelo.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Responder' }));
    expect(await screen.findByText('Respuesta correcta: [FICTICIO] Hueso A')).toBeInTheDocument();
    // Tras contestar, el modelo resalta la respuesta correcta.
    expect(screen.getByTestId('quiz-viewer')).toHaveAttribute('data-highlight', STRUCTURE_ID);
    expect(await api.calls(`PUT ${ATTEMPT_API}items/0/answer/`)[0]?.json()).toEqual({
      structure_id: STRUCTURE_ID,
    });

    await user.click(screen.getByRole('button', { name: 'Siguiente' }));
    expect(screen.getByTestId('quiz-viewer')).toHaveAttribute('data-highlight', OTHER_ID);
    await user.type(screen.getByRole('textbox', { name: 'Nombre de la estructura' }), 'hueso b');
    await user.click(screen.getByRole('button', { name: 'Responder' }));
    expect(await screen.findByText('Incorrecto')).toBeInTheDocument();
    expect(screen.getByText('Hueso B · Bone B')).toBeInTheDocument();
  });

  it('en examen guarda sin corregir y muestra el resultado al terminar', async () => {
    const assessment = { slug: 'spotter-ficticio', title: { es: '[FICTICIO] Examen', en: '' } };
    const attempt = makeAttempt({
      mode: 'EXAM',
      assessment,
      correct_count: null,
      deadline: '2099-01-01T00:00:00Z',
    });
    const finished = makeAttempt({
      mode: 'EXAM',
      assessment,
      status: 'FINISHED',
      correct_count: 1,
      answered_count: 1,
      score_percent: 50,
      passing_percent: 50,
      passed: true,
      finished_at: '2026-12-20T10:05:00Z',
      items: [
        makeItem({
          answer: { option: 'b' },
          answered_at: '2026-12-20T10:01:00Z',
          feedback: makeFeedback(),
        }),
        makeItem({ position: 1, feedback: makeFeedback({ is_correct: null }) }),
      ],
    });
    mockApi({
      ...signedIn,
      [`GET ${ATTEMPT_API}`]: () => json(attempt),
      [`PUT ${ATTEMPT_API}items/0/answer/`]: () =>
        json(makeItem({ answer: { option: 'b' }, answered_at: '2026-12-20T10:01:00Z' })),
      [`POST ${ATTEMPT_API}finish/`]: () => json(finished),
    });
    const { user } = renderApp(`/evaluations/attempts/${ATTEMPT_ID}`);

    expect(await screen.findByTestId('exam-timer')).toHaveTextContent(/Tiempo restante:/);
    await user.click(await screen.findByRole('radio', { name: 'Sistema óseo' }));
    await user.click(screen.getByRole('button', { name: 'Responder' }));
    expect(await screen.findByText('Respuesta guardada.')).toBeInTheDocument();
    expect(screen.queryByTestId('question-feedback')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cambiar la respuesta' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Terminar' }));
    expect(
      screen.getByText('Quedan preguntas sin contestar. ¿Terminar de todos modos?'),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Terminar' }));

    expect(await screen.findByTestId('attempt-score')).toHaveTextContent('50 %');
    expect(screen.getByText('1 de 2 correctas · Aprobado')).toBeInTheDocument();
    expect(screen.getAllByTestId('question-feedback')).toHaveLength(2);
    expect(screen.getByText('Sin contestar')).toBeInTheDocument();
  });

  it('un intento ajeno o inexistente no se muestra', async () => {
    mockApi({
      ...signedIn,
      [`GET ${ATTEMPT_API}`]: () => apiError(404, 'not_found', 'No encontrado.'),
    });
    renderApp(`/evaluations/attempts/${ATTEMPT_ID}`);

    expect(await screen.findByText(/No se pudo cargar el intento/)).toBeInTheDocument();
  });
});

describe('resultados y estadísticas (/evaluations/statistics)', () => {
  it('resume los aciertos, los errores frecuentes y el historial', async () => {
    mockApi({
      ...signedIn,
      'GET /api/v1/assessments/statistics/': () => json(makeStatistics()),
      'GET /api/v1/assessments/attempts/': () =>
        json(
          page([
            makeAttempt({ id: 'b0000000-0000-4000-8000-0000000000b2' }),
            makeAttempt({ status: 'FINISHED', score_percent: 75, correct_count: 3 }),
          ]),
        ),
    });
    renderApp('/evaluations/statistics');

    expect(
      await screen.findByRole('heading', { name: 'Mis resultados y estadísticas', level: 1 }),
    ).toBeInTheDocument();
    expect(screen.getByText('Aciertos').nextElementSibling).toHaveTextContent('70 %');
    expect(screen.getByText('Estructuras dominadas').nextElementSibling).toHaveTextContent('3');
    expect(screen.getByText('5 de 6 (83,3 %)')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '[FICTICIO] Hueso A' })).toHaveAttribute(
      'href',
      `/atlas/structures/${STRUCTURE_ID}`,
    );
    expect(await screen.findByRole('link', { name: 'Seguir' })).toHaveAttribute(
      'href',
      '/evaluations/attempts/b0000000-0000-4000-8000-0000000000b2',
    );
    expect(screen.getByRole('link', { name: 'Ver' })).toHaveAttribute(
      'href',
      `/evaluations/attempts/${ATTEMPT_ID}`,
    );
  });

  it('pide iniciar sesión', async () => {
    mockApi();
    const { router } = renderApp('/evaluations/statistics');

    await waitFor(() => expect(currentPath(router)).toMatch(/^\/login/));
  });
});
