import { screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { makeAttempt } from '../../test/assessments';
import { apiError, json, mockApi, noContent, sessionFor, testUser } from '../../test/api';
import { page } from '../../test/anatomy';
import {
  ACTIVITY_ITEM_ID,
  ASSESSMENT_ITEM_ID,
  COURSE_ATTEMPT_ID,
  COURSE_ID,
  GROUP_ID,
  INSTITUTION_ID,
  INVITATION_ID,
  makeActivityItem,
  makeCourseDetail,
  makeCourseStatistics,
  makeCourseSummary,
  makeGradebook,
  makeInstitution,
  makeInvitation,
  makeModule,
  makeProgress,
  makeStudent,
  makeTeacherCourse,
  MODULE_ID,
  OTHER_TEACHER_ID,
  STUDENT_ID,
  TEACHER_ID,
} from '../../test/courses';
import { makeLearningItem } from '../../test/learning';
import { currentPath, renderApp } from '../../test/render';

const NEW_COURSE_ID = 'c1000000-0000-4000-8000-000000000002';
const COURSE_API = `/api/v1/courses/${COURSE_ID}`;
const COURSE_TITLE = '[FICTICIO] Anatomía del miembro superior';

const signedIn = (user = testUser) => ({
  'POST /api/v1/auth/refresh/': () => json(sessionFor(user)),
  'GET /api/v1/users/me/': () => json(user),
});
const teacher = { ...testUser, id: TEACHER_ID, roles: ['TEACHER' as const] };

async function bodyOf(request: Request | undefined): Promise<unknown> {
  return request ? await request.json() : undefined;
}

describe('mis cursos (/app/courses)', () => {
  it('lista mis cursos, avisa de las invitaciones y entra con un código', async () => {
    const api = mockApi({
      ...signedIn(),
      'GET /api/v1/courses/': () => json([makeCourseSummary()]),
      'GET /api/v1/institutions/': () => json([makeInstitution()]),
      'GET /api/v1/institutions/invitations/': () => json([makeInvitation()]),
      'POST /api/v1/courses/join/': () => json(makeCourseDetail()),
      [`GET ${COURSE_API}/`]: () => json(makeCourseDetail()),
      [`GET ${COURSE_API}/progress/`]: () => json([]),
    });
    const { user, router } = renderApp('/app/courses');

    expect(
      await screen.findByRole('heading', { name: 'Mis cursos', level: 1 }),
    ).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: COURSE_TITLE })).toBeInTheDocument();
    expect(screen.getByText('ANAT-101 · 2026-2027 · Activo')).toBeInTheDocument();
    expect(screen.getByText('Estudiante · 12 estudiantes · 2 elementos')).toBeInTheDocument();
    expect(await screen.findByText(/Tienes 1 invitación pendiente/)).toBeInTheDocument();
    // Solo docentes y administración crean cursos.
    expect(screen.queryByRole('heading', { name: 'Crear un curso' })).not.toBeInTheDocument();

    await user.type(screen.getByRole('textbox', { name: 'Código del curso' }), 'anat ejem');
    await user.click(screen.getByRole('button', { name: 'Entrar en el curso' }));

    await waitFor(() => expect(currentPath(router)).toBe(`/app/courses/${COURSE_ID}`));
    expect(await bodyOf(api.calls('POST /api/v1/courses/join/')[0])).toEqual({ code: 'anat ejem' });
  });

  it('muestra el error del código junto al campo', async () => {
    mockApi({
      ...signedIn(),
      'GET /api/v1/courses/': () => json([]),
      'GET /api/v1/institutions/': () => json([]),
      'GET /api/v1/institutions/invitations/': () => json([]),
      'POST /api/v1/courses/join/': () =>
        apiError(400, 'invalid_code', 'Datos no válidos.', {
          code: ['No hay ningún curso con ese código.'],
        }),
    });
    const { user } = renderApp('/app/courses');

    expect(await screen.findByText('Todavía no participas en ningún curso.')).toBeInTheDocument();
    await user.type(screen.getByRole('textbox', { name: 'Código del curso' }), 'XXXXXXXX');
    await user.click(screen.getByRole('button', { name: 'Entrar en el curso' }));

    expect(await screen.findByText('No hay ningún curso con ese código.')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Código del curso' })).toHaveAttribute(
      'aria-invalid',
      'true',
    );
  });

  it('el profesorado crea cursos y la administración llega a su institución', async () => {
    const api = mockApi({
      ...signedIn(teacher),
      'GET /api/v1/courses/': () => json([]),
      'GET /api/v1/institutions/': () =>
        json([makeInstitution({ my_roles: ['TEACHER', 'INSTITUTION_ADMIN'] })]),
      'GET /api/v1/institutions/invitations/': () => json([]),
      [`POST /api/v1/institutions/${INSTITUTION_ID}/courses/`]: () =>
        json(makeCourseSummary({ id: NEW_COURSE_ID, status: 'DRAFT', my_role: 'TEACHER' }), 201),
      [`GET /api/v1/courses/${NEW_COURSE_ID}/`]: () =>
        json(makeTeacherCourse({ id: NEW_COURSE_ID, modules: [] })),
    });
    const { user, router } = renderApp('/app/courses');

    expect(
      await screen.findByRole('link', { name: 'Administrar [FICTICIO] Universidad de Ejemplo' }),
    ).toHaveAttribute('href', `/app/institutions/${INSTITUTION_ID}`);
    await user.type(screen.getByRole('textbox', { name: 'Título' }), '[[FICTICIO] Neuroanatomía');
    await user.type(
      screen.getByRole('textbox', { name: 'Curso académico o periodo (opcional)' }),
      '2026-2027',
    );
    await user.click(screen.getByRole('button', { name: 'Crear el curso' }));

    await waitFor(() => expect(currentPath(router)).toBe(`/app/courses/${NEW_COURSE_ID}`));
    expect(
      await bodyOf(api.calls(`POST /api/v1/institutions/${INSTITUTION_ID}/courses/`)[0]),
    ).toEqual({ title: '[FICTICIO] Neuroanatomía', code: '', term: '2026-2027' });
  });
});

describe('invitaciones (/app/invitations)', () => {
  it('acepta una invitación', async () => {
    let pending = [makeInvitation()];
    const api = mockApi({
      ...signedIn(),
      'GET /api/v1/institutions/invitations/': () => json(pending),
      [`POST /api/v1/institutions/invitations/${INVITATION_ID}/accept/`]: () => {
        pending = [];
        return json(makeInstitution({ my_roles: ['TEACHER'] }));
      },
      'GET /api/v1/institutions/': () => json([makeInstitution({ my_roles: ['TEACHER'] })]),
      'GET /api/v1/courses/': () => json([]),
    });
    const { user } = renderApp('/app/invitations');

    expect(await screen.findByText('Rol: Docente')).toBeInTheDocument();
    expect(screen.getByText(/Te invita Adela Ficticia\./)).toBeInTheDocument();
    await user.click(
      screen.getByRole('button', { name: 'Aceptar: [FICTICIO] Universidad de Ejemplo' }),
    );

    expect(
      await screen.findByText(/Ya formas parte de \[FICTICIO\] Universidad de Ejemplo\./),
    ).toBeInTheDocument();
    expect(await screen.findByText('No tienes invitaciones pendientes.')).toBeInTheDocument();
    expect(
      api.calls(`POST /api/v1/institutions/invitations/${INVITATION_ID}/accept/`),
    ).toHaveLength(1);
  });

  it('rechaza una invitación', async () => {
    const api = mockApi({
      ...signedIn(),
      'GET /api/v1/institutions/invitations/': () => json([makeInvitation()]),
      [`POST /api/v1/institutions/invitations/${INVITATION_ID}/decline/`]: () => noContent(),
      'GET /api/v1/institutions/': () => json([]),
      'GET /api/v1/courses/': () => json([]),
    });
    const { user } = renderApp('/app/invitations');

    await user.click(
      await screen.findByRole('button', { name: 'Rechazar: [FICTICIO] Universidad de Ejemplo' }),
    );
    expect(await screen.findByText(/Has rechazado la invitación\./)).toBeInTheDocument();
    expect(
      api.calls(`POST /api/v1/institutions/invitations/${INVITATION_ID}/decline/`),
    ).toHaveLength(1);
  });

  it('pide verificar el correo antes de mostrar invitaciones', async () => {
    const unverified = { ...testUser, email_verified: false, email_verification_required: true };
    const api = mockApi(signedIn(unverified));
    renderApp('/app/invitations');

    expect(
      await screen.findByText('Verifica tu correo para ver y aceptar invitaciones.'),
    ).toBeInTheDocument();
    expect(api.calls('GET /api/v1/institutions/invitations/')).toHaveLength(0);
  });
});

describe('curso (/app/courses/:id): estudiante', () => {
  it('muestra el contenido de su grupo, su avance, empieza una evaluación y sale del curso', async () => {
    const api = mockApi({
      ...signedIn(),
      [`GET ${COURSE_API}/`]: () => json(makeCourseDetail()),
      [`GET ${COURSE_API}/progress/`]: () => json(makeProgress()),
      [`POST ${COURSE_API}/items/${ASSESSMENT_ITEM_ID}/attempts/`]: () =>
        json(makeAttempt({ id: COURSE_ATTEMPT_ID, mode: 'EXAM' }), 201),
      [`GET /api/v1/assessments/attempts/${COURSE_ATTEMPT_ID}/`]: () =>
        json(makeAttempt({ id: COURSE_ATTEMPT_ID, mode: 'EXAM' })),
    });
    const { user, router } = renderApp(`/app/courses/${COURSE_ID}`);

    expect(
      await screen.findByRole('heading', { name: COURSE_TITLE, level: 1 }),
    ).toBeInTheDocument();
    expect(screen.getByText('Profesorado: Diego Ficticio · Tu grupo: Grupo A')).toBeInTheDocument();
    expect(screen.queryByRole('tablist')).not.toBeInTheDocument();
    expect(await screen.findByText('En curso · Paso 2 de 3')).toBeInTheDocument();
    expect(
      screen.getByText('Intentos: 1 de 2 · Mejor resultado: 75 % · Aprobada'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('[FICTICIO] Leed la lección antes de la práctica.'),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'Abrir: [FICTICIO] Lección del brazo' }),
    ).toHaveAttribute('href', '/learning/lessons/ficticio-leccion-brazo');

    await user.click(screen.getByRole('button', { name: 'Empezar: [FICTICIO] Control del brazo' }));
    await waitFor(() =>
      expect(currentPath(router)).toBe(`/evaluations/attempts/${COURSE_ATTEMPT_ID}`),
    );
    expect(api.calls(`POST ${COURSE_API}/items/${ASSESSMENT_ITEM_ID}/attempts/`)).toHaveLength(1);
  });

  it('continúa un intento abierto y respeta los intentos y las fechas', async () => {
    mockApi({
      ...signedIn(),
      [`GET ${COURSE_API}/`]: () =>
        json(
          makeCourseDetail({
            modules: [
              makeModule({
                items: [
                  makeActivityItem({ available_from: '2099-01-01T10:00:00Z', is_open: false }),
                  makeActivityItem({
                    id: 'e1000000-0000-4000-8000-000000000003',
                    kind: 'ASSESSMENT',
                    activity: null,
                    assessment: makeCourseDetail().modules[0]!.items[1]!.assessment,
                    max_attempts: 1,
                  }),
                ],
              }),
            ],
          }),
        ),
      [`GET ${COURSE_API}/progress/`]: () =>
        json([
          { item: ACTIVITY_ITEM_ID, status: 'NOT_STARTED', position: null, step_count: 3 },
          {
            item: 'e1000000-0000-4000-8000-000000000003',
            attempts: 1,
            max_attempts: 1,
            best_score: null,
            in_progress_attempt: COURSE_ATTEMPT_ID,
            results_hidden: false,
          },
        ]),
    });
    renderApp(`/app/courses/${COURSE_ID}`);

    expect(await screen.findByText('Todavía no está disponible.')).toBeInTheDocument();
    expect(
      await screen.findByRole('link', {
        name: 'Continuar el intento: [FICTICIO] Control del brazo',
      }),
    ).toHaveAttribute('href', `/evaluations/attempts/${COURSE_ATTEMPT_ID}`);
  });

  it('sale del curso después de confirmarlo', async () => {
    const api = mockApi({
      ...signedIn(),
      [`GET ${COURSE_API}/`]: () => json(makeCourseDetail()),
      [`GET ${COURSE_API}/progress/`]: () => json(makeProgress()),
      [`POST ${COURSE_API}/leave/`]: () => noContent(),
      'GET /api/v1/courses/': () => json([]),
      'GET /api/v1/institutions/': () => json([]),
      'GET /api/v1/institutions/invitations/': () => json([]),
    });
    const { user, router } = renderApp(`/app/courses/${COURSE_ID}`);

    await user.click(await screen.findByRole('button', { name: 'Salir del curso' }));
    expect(screen.getByText(/el profesorado dejará de ver tu trabajo/)).toBeInTheDocument();
    expect(api.calls(`POST ${COURSE_API}/leave/`)).toHaveLength(0);
    await user.click(screen.getByRole('button', { name: 'Sí, continuar' }));

    await waitFor(() => expect(currentPath(router)).toBe('/app/courses'));
    expect(api.calls(`POST ${COURSE_API}/leave/`)).toHaveLength(1);
  });

  it('el resultado de un examen con nota al cierre espera a la fecha y vuelve al curso', async () => {
    const attempt = makeAttempt({
      id: COURSE_ATTEMPT_ID,
      mode: 'EXAM',
      status: 'FINISHED',
      correct_count: null,
      score_percent: null,
      finished_at: '2026-12-22T10:00:00Z',
      results_available_at: '2099-01-20T10:00:00Z',
      assessment: {
        slug: 'curso-0123456789abcdef',
        title: { es: '[FICTICIO] Control del brazo', en: '' },
        course: { id: COURSE_ID, title: COURSE_TITLE },
      },
    });
    mockApi({
      ...signedIn(),
      [`GET /api/v1/assessments/attempts/${COURSE_ATTEMPT_ID}/`]: () => json(attempt),
    });
    renderApp(`/evaluations/attempts/${COURSE_ATTEMPT_ID}`);

    expect(await screen.findByText(/Tus respuestas están guardadas/)).toBeInTheDocument();
    expect(screen.queryByTestId('attempt-score')).not.toBeInTheDocument();
    expect(
      screen.queryByRole('heading', { name: 'Revisión de las preguntas' }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Volver al curso' })).toHaveAttribute(
      'href',
      `/app/courses/${COURSE_ID}`,
    );
  });
});

describe('curso (/app/courses/:id): panel docente', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('organiza el contenido: módulos, actividades y eliminación con confirmación', async () => {
    const withSecondModule = makeTeacherCourse({
      modules: [
        makeModule(),
        makeModule({
          id: 'd1000000-0000-4000-8000-000000000002',
          title: 'Bloque 2',
          position: 1,
          items: [],
        }),
      ],
    });
    const api = mockApi({
      ...signedIn(teacher),
      [`GET ${COURSE_API}/`]: () => json(makeTeacherCourse()),
      'GET /api/v1/learning/items/': () => json(page([makeLearningItem('LESSON')])),
      [`POST ${COURSE_API}/modules/`]: () => json(withSecondModule, 201),
      [`POST ${COURSE_API}/items/`]: () => json(makeActivityItem(), 201),
      [`DELETE ${COURSE_API}/items/${ACTIVITY_ITEM_ID}/`]: () => noContent(),
    });
    const { user } = renderApp(`/app/courses/${COURSE_ID}`);

    expect(await screen.findByRole('tab', { name: 'Contenido' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(screen.getByText(/no tienen vigilancia/)).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: '[FICTICIO] Bloque 1: el brazo' }),
    ).toBeInTheDocument();

    await user.type(screen.getByRole('textbox', { name: 'Título del módulo' }), 'Bloque 2');
    await user.click(screen.getByRole('button', { name: 'Añadir un módulo' }));
    expect(await screen.findByRole('heading', { name: 'Bloque 2' })).toBeInTheDocument();
    expect(await bodyOf(api.calls(`POST ${COURSE_API}/modules/`)[0])).toEqual({
      title: 'Bloque 2',
      description: '',
    });

    await user.click(
      screen.getByRole('button', { name: 'Añadir una actividad: [FICTICIO] Bloque 1: el brazo' }),
    );
    await user.selectOptions(
      screen.getByRole('combobox', { name: 'Actividad publicada' }),
      'Lección · [FICTICIO] Lección de ejemplo del brazo',
    );
    await user.click(screen.getByRole('checkbox', { name: 'Grupo A' }));
    await user.click(screen.getByRole('button', { name: 'Añadir' }));
    await waitFor(() => expect(api.calls(`POST ${COURSE_API}/items/`)).toHaveLength(1));
    expect(await bodyOf(api.calls(`POST ${COURSE_API}/items/`)[0])).toEqual({
      module: MODULE_ID,
      kind: 'ACTIVITY',
      activity_kind: 'LESSON',
      activity_slug: 'ficticio-leccion-brazo',
      notes: '',
      available_from: null,
      due_at: null,
      max_attempts: null,
      results_visibility: 'IMMEDIATE',
      groups: [GROUP_ID],
    });

    await user.click(
      screen.getByRole('button', { name: 'Eliminar el elemento: [FICTICIO] Lección del brazo' }),
    );
    expect(api.calls(`DELETE ${COURSE_API}/items/${ACTIVITY_ITEM_ID}/`)).toHaveLength(0);
    await user.click(screen.getByRole('button', { name: 'Sí, continuar' }));
    await waitFor(() =>
      expect(api.calls(`DELETE ${COURSE_API}/items/${ACTIVITY_ITEM_ID}/`)).toHaveLength(1),
    );
  });

  it('gestiona el código, los grupos y los estudiantes', async () => {
    const api = mockApi({
      ...signedIn(teacher),
      [`GET ${COURSE_API}/`]: () => json(makeTeacherCourse()),
      [`GET ${COURSE_API}/students/`]: () => json([makeStudent()]),
      [`PATCH ${COURSE_API}/students/${STUDENT_ID}/`]: () => noContent(),
      [`POST ${COURSE_API}/groups/`]: () =>
        json(
          { id: 'f1000000-0000-4000-8000-000000000002', name: 'Grupo B', student_count: 0 },
          201,
        ),
      [`POST ${COURSE_API}/join-code/`]: () => json(makeTeacherCourse({ join_code: 'BCDFGHJK' })),
    });
    const { user } = renderApp(`/app/courses/${COURSE_ID}?seccion=students`);

    expect(await screen.findByTestId('join-code')).toHaveTextContent('ANATEJEM');
    expect(await screen.findByText('estudiante.ficticia@example.com')).toBeInTheDocument();

    await user.selectOptions(
      screen.getByRole('combobox', { name: 'Grupo de Ana Ficticia' }),
      'Sin grupo',
    );
    await waitFor(() =>
      expect(api.calls(`PATCH ${COURSE_API}/students/${STUDENT_ID}/`)).toHaveLength(1),
    );
    expect(await bodyOf(api.calls(`PATCH ${COURSE_API}/students/${STUDENT_ID}/`)[0])).toEqual({
      group: null,
    });

    await user.type(screen.getByRole('textbox', { name: 'Nombre del grupo' }), 'Grupo B');
    await user.click(screen.getByRole('button', { name: 'Crear el grupo' }));
    await waitFor(() => expect(api.calls(`POST ${COURSE_API}/groups/`)).toHaveLength(1));
    expect(await bodyOf(api.calls(`POST ${COURSE_API}/groups/`)[0])).toEqual({ name: 'Grupo B' });

    await user.click(screen.getByRole('button', { name: 'Generar un código nuevo' }));
    await user.click(screen.getByRole('button', { name: 'Sí, continuar' }));
    await waitFor(() => expect(screen.getByTestId('join-code')).toHaveTextContent('BCDFGHJK'));
  });

  it('muestra las calificaciones y descarga el CSV', async () => {
    const created = vi.fn(() => 'blob:calificaciones');
    vi.spyOn(URL, 'createObjectURL').mockImplementation(created);
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    const api = mockApi({
      ...signedIn(teacher),
      [`GET ${COURSE_API}/`]: () => json(makeTeacherCourse()),
      [`GET ${COURSE_API}/gradebook/`]: () => json(makeGradebook()),
      [`GET ${COURSE_API}/gradebook.csv`]: () =>
        new Response('\ufeffApellidos;Nombre\n', { headers: { 'Content-Type': 'text/csv' } }),
    });
    const { user } = renderApp(`/app/courses/${COURSE_ID}?seccion=grades`);

    const table = await screen.findByRole('table', { name: 'Calificaciones de los estudiantes' });
    const row = within(table).getByRole('row', { name: /Ana Ficticia/ });
    expect(within(row).getByText('Completada · con retraso')).toBeInTheDocument();
    expect(within(row).getByText('75 % · Aprobada · 2 intentos')).toBeInTheDocument();
    expect(within(row).getByText('2/2')).toBeInTheDocument();

    await user.selectOptions(screen.getByRole('combobox', { name: 'Grupo' }), 'Grupo A');
    await waitFor(() =>
      expect(
        new URL(api.calls(`GET ${COURSE_API}/gradebook/`).at(-1)!.url).searchParams.get('group'),
      ).toBe(GROUP_ID),
    );
    await user.click(screen.getByRole('button', { name: 'Descargar CSV' }));
    await waitFor(() => expect(created).toHaveBeenCalledTimes(1));
    expect(
      new URL(api.calls(`GET ${COURSE_API}/gradebook.csv`)[0]!.url).searchParams.get('group'),
    ).toBe(GROUP_ID);
  });

  it('muestra las estadísticas del curso', async () => {
    mockApi({
      ...signedIn(teacher),
      [`GET ${COURSE_API}/`]: () => json(makeTeacherCourse()),
      [`GET ${COURSE_API}/statistics/`]: () => json(makeCourseStatistics()),
    });
    renderApp(`/app/courses/${COURSE_ID}?seccion=statistics`);

    expect(await screen.findByText('1 estudiante en el curso')).toBeInTheDocument();
    expect(screen.getByText('Sistema óseo')).toBeInTheDocument();
    expect(screen.getAllByText('3 de 4 correctas')).toHaveLength(2);
    expect(screen.getByRole('link', { name: '[FICTICIO] Húmero' })).toHaveAttribute(
      'href',
      '/atlas/structures/c0000000-0000-4000-8000-0000000000c1',
    );
    expect(screen.getByText('2 errores')).toBeInTheDocument();
    expect(screen.getByText('100 %')).toBeInTheDocument();
  });

  it('guarda los datos del curso y añade docentes', async () => {
    const api = mockApi({
      ...signedIn(teacher),
      [`GET ${COURSE_API}/`]: () => json(makeTeacherCourse()),
      [`PATCH ${COURSE_API}/`]: () =>
        json(makeTeacherCourse({ title: '[FICTICIO] Miembro superior' })),
      [`GET /api/v1/institutions/${INSTITUTION_ID}/teachers/`]: () =>
        json([
          {
            id: TEACHER_ID,
            first_name: 'Diego',
            last_name: 'Ficticio',
            email: 'diego@example.com',
          },
          {
            id: OTHER_TEACHER_ID,
            first_name: 'Eva',
            last_name: 'Ficticia',
            email: 'eva@example.com',
          },
        ]),
      [`POST ${COURSE_API}/teachers/`]: () => json(makeTeacherCourse()),
    });
    const { user } = renderApp(`/app/courses/${COURSE_ID}?seccion=settings`);

    const title = await screen.findByRole('textbox', { name: 'Título' });
    await user.clear(title);
    await user.type(title, '[[FICTICIO] Miembro superior');
    await user.click(screen.getByRole('radio', { name: /Archivado/ }));
    await user.click(screen.getByRole('button', { name: 'Guardar' }));
    expect(await screen.findByText('Cambios guardados.')).toBeInTheDocument();
    expect(await bodyOf(api.calls(`PATCH ${COURSE_API}/`)[0])).toEqual({
      title: '[FICTICIO] Miembro superior',
      code: 'ANAT-101',
      term: '2026-2027',
      description: '[FICTICIO] Curso de ejemplo.',
      status: 'ARCHIVED',
    });

    // Con un solo docente no se puede quitar.
    expect(screen.getByRole('button', { name: 'Quitar: Diego Ficticio' })).toBeDisabled();
    await user.selectOptions(
      await screen.findByRole('combobox', { name: 'Docente de la institución' }),
      'Eva Ficticia · eva@example.com',
    );
    await user.click(screen.getByRole('button', { name: 'Añadir al curso' }));
    await waitFor(() => expect(api.calls(`POST ${COURSE_API}/teachers/`)).toHaveLength(1));
    expect(await bodyOf(api.calls(`POST ${COURSE_API}/teachers/`)[0])).toEqual({
      user: OTHER_TEACHER_ID,
    });
  });
});
