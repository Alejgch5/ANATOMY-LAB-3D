import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { page } from '../../test/anatomy';
import { MODEL_ID } from '../../test/assessments';
import { apiError, json, mockApi, noContent, sessionFor, testUser } from '../../test/api';
import {
  ACTIVITY_ITEM_ID,
  ASSESSMENT_ITEM_ID,
  COURSE_ID,
  GROUP_ID,
  INSTITUTION_ID,
  makeActivityItem,
  makeAssessmentItem,
  makeCourseDetail,
  makeInstitution,
  makeMember,
  makeModule,
  makeTeacherCourse,
  MODULE_ID,
  TEACHER_ID,
} from '../../test/courses';
import { renderApp } from '../../test/render';
import { testRegions, testSystems } from '../../test/viewer';

const COURSE_API = `/api/v1/courses/${COURSE_ID}`;
const SECOND_MODULE_ID = 'd1000000-0000-4000-8000-000000000002';
const teacher = { ...testUser, id: TEACHER_ID, roles: ['TEACHER' as const] };
const signedIn = (user = testUser) => ({
  'POST /api/v1/auth/refresh/': () => json(sessionFor(user)),
  'GET /api/v1/users/me/': () => json(user),
});
const catalogs = {
  'GET /api/v1/anatomy/systems/': () => json(testSystems),
  'GET /api/v1/anatomy/regions/': () => json(testRegions),
  'GET /api/v1/anatomy/assets/': () =>
    json(page([{ id: MODEL_ID, title: '[FICTICIO] Modelo de ejemplo del brazo' }])),
} as const;

async function bodyOf(request: Request | undefined): Promise<unknown> {
  return request ? await request.json() : undefined;
}

describe('panel docente: edición del curso', () => {
  it('añade una evaluación del curso con sus reglas', async () => {
    const api = mockApi({
      ...signedIn(teacher),
      ...catalogs,
      [`GET ${COURSE_API}/`]: () => json(makeTeacherCourse()),
      [`POST ${COURSE_API}/items/`]: () => json(makeAssessmentItem(), 201),
    });
    const { user } = renderApp(`/app/courses/${COURSE_ID}`);

    await user.click(
      await screen.findByRole('button', {
        name: 'Añadir una evaluación: [FICTICIO] Bloque 1: el brazo',
      }),
    );
    const form = screen.getByRole('heading', { name: 'Añadir una evaluación' }).closest('form')!;
    const inForm = within(form);
    await user.type(inForm.getByRole('textbox', { name: 'Título de la evaluación' }), 'Parcial 1');
    await user.click(inForm.getByRole('checkbox', { name: /Sistema de una estructura/ }));
    await user.click(inForm.getByRole('checkbox', { name: /Región de una estructura/ }));
    await user.click(inForm.getByRole('button', { name: 'Añadir' }));
    expect(inForm.getByText('Elige al menos un tipo de pregunta.')).toBeInTheDocument();

    await user.click(inForm.getByRole('checkbox', { name: /^Spotter/ }));
    await user.click(inForm.getByRole('button', { name: 'Añadir' }));
    expect(inForm.getByText('Elige un modelo 3D para las preguntas 3D.')).toBeInTheDocument();
    await user.selectOptions(
      inForm.getByRole('combobox', { name: 'Modelo 3D' }),
      '[FICTICIO] Modelo de ejemplo del brazo',
    );
    await user.click(inForm.getByRole('checkbox', { name: 'Sistema esquelético' }));
    await user.click(inForm.getByRole('checkbox', { name: 'Brazo' }));
    const count = inForm.getByRole('spinbutton', { name: 'Número de preguntas' });
    await user.clear(count);
    await user.type(count, '6');
    await user.type(inForm.getByRole('spinbutton', { name: 'Tiempo límite (minutos)' }), '20');
    await user.type(
      inForm.getByRole('spinbutton', { name: 'Segundos por estación de spotter' }),
      '45',
    );
    await user.type(
      inForm.getByRole('spinbutton', { name: 'Porcentaje para aprobar (opcional)' }),
      '60',
    );
    await user.type(inForm.getByRole('spinbutton', { name: /Intentos permitidos/ }), '2');
    await user.type(inForm.getByLabelText('Fecha de entrega (opcional)'), '2027-03-01T09:30');
    await user.click(inForm.getByRole('radio', { name: /Al cerrar el plazo/ }));
    await user.click(inForm.getByRole('button', { name: 'Añadir' }));

    await waitFor(() => expect(api.calls(`POST ${COURSE_API}/items/`)).toHaveLength(1));
    const body = (await bodyOf(api.calls(`POST ${COURSE_API}/items/`)[0])) as Record<
      string,
      unknown
    >;
    expect(body).toMatchObject({
      module: MODULE_ID,
      kind: 'ASSESSMENT',
      assessment: {
        title: 'Parcial 1',
        kinds: ['SPOTTER'],
        system_codes: ['skeletal'],
        region_codes: ['arm'],
        asset: MODEL_ID,
        question_count: 6,
        mode: 'EXAM',
        time_limit_minutes: 20,
        station_seconds: 45,
        passing_percent: 60,
      },
      max_attempts: 2,
      results_visibility: 'AFTER_CLOSE',
      groups: [],
    });
    expect(new Date(body.due_at as string).getFullYear()).toBe(2027);
  });

  it('edita un elemento y explica por qué no se puede cambiar', async () => {
    const api = mockApi({
      ...signedIn(teacher),
      [`GET ${COURSE_API}/`]: () => json(makeTeacherCourse()),
      [`PATCH ${COURSE_API}/items/${ASSESSMENT_ITEM_ID}/`]: () =>
        apiError(409, 'has_attempts', 'Ya hay intentos: no se pueden cambiar las preguntas.'),
      [`PATCH ${COURSE_API}/items/${ACTIVITY_ITEM_ID}/`]: () => json(makeActivityItem()),
    });
    const { user } = renderApp(`/app/courses/${COURSE_ID}`);

    await user.click(
      await screen.findByRole('button', {
        name: 'Editar el elemento: [FICTICIO] Control del brazo',
      }),
    );
    const title = screen.getByRole('textbox', { name: 'Título de la evaluación' });
    await user.clear(title);
    await user.type(title, 'Control 1');
    const attempts = screen.getByRole('spinbutton', { name: /Intentos permitidos/ });
    await user.clear(attempts);
    await user.type(attempts, '3');
    await user.click(screen.getByRole('button', { name: 'Guardar' }));
    expect(
      await screen.findByText('Ya hay intentos: no se pueden cambiar las preguntas.'),
    ).toBeInTheDocument();
    expect(await bodyOf(api.calls(`PATCH ${COURSE_API}/items/${ASSESSMENT_ITEM_ID}/`)[0])).toEqual({
      notes: '',
      available_from: null,
      due_at: '2099-01-20T10:00:00.000Z',
      max_attempts: 3,
      results_visibility: 'IMMEDIATE',
      groups: [],
      assessment: { title: 'Control 1' },
    });
    await user.click(screen.getByRole('button', { name: 'Cancelar' }));

    // Bajar la actividad un puesto.
    await user.click(screen.getByRole('button', { name: 'Bajar: [FICTICIO] Lección del brazo' }));
    await waitFor(() =>
      expect(api.calls(`PATCH ${COURSE_API}/items/${ACTIVITY_ITEM_ID}/`)).toHaveLength(1),
    );
    expect(await bodyOf(api.calls(`PATCH ${COURSE_API}/items/${ACTIVITY_ITEM_ID}/`)[0])).toEqual({
      position: 1,
    });
  });

  it('renombra, ordena y elimina módulos', async () => {
    const course = makeTeacherCourse({
      modules: [
        makeModule(),
        makeModule({ id: SECOND_MODULE_ID, title: 'Bloque 2', position: 1, items: [] }),
      ],
    });
    const api = mockApi({
      ...signedIn(teacher),
      [`GET ${COURSE_API}/`]: () => json(course),
      [`PATCH ${COURSE_API}/modules/${MODULE_ID}/`]: () => json(course),
      [`PATCH ${COURSE_API}/modules/${SECOND_MODULE_ID}/`]: () => json(course),
      [`DELETE ${COURSE_API}/modules/${SECOND_MODULE_ID}/`]: () => noContent(),
    });
    const { user } = renderApp(`/app/courses/${COURSE_ID}`);

    expect(await screen.findByText('Este módulo todavía no tiene elementos.')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Subir: [FICTICIO] Bloque 1: el brazo' }),
    ).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Subir: Bloque 2' }));
    await waitFor(() =>
      expect(api.calls(`PATCH ${COURSE_API}/modules/${SECOND_MODULE_ID}/`)).toHaveLength(1),
    );
    expect(await bodyOf(api.calls(`PATCH ${COURSE_API}/modules/${SECOND_MODULE_ID}/`)[0])).toEqual({
      position: 0,
    });

    await user.click(screen.getByRole('button', { name: 'Editar: [FICTICIO] Bloque 1: el brazo' }));
    const title = screen.getByDisplayValue('[FICTICIO] Bloque 1: el brazo');
    await user.clear(title);
    await user.type(title, 'Bloque 1 bis');
    await user.type(
      screen.getAllByRole('textbox', { name: 'Descripción (opcional)' })[0]!,
      'Repaso',
    );
    await user.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() =>
      expect(api.calls(`PATCH ${COURSE_API}/modules/${MODULE_ID}/`)).toHaveLength(1),
    );
    expect(await bodyOf(api.calls(`PATCH ${COURSE_API}/modules/${MODULE_ID}/`)[0])).toEqual({
      title: 'Bloque 1 bis',
      description: 'Repaso',
    });

    await user.click(screen.getByRole('button', { name: 'Eliminar el módulo: Bloque 2' }));
    expect(screen.getByText(/Se eliminarán también sus elementos/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Sí, continuar' }));
    await waitFor(() =>
      expect(api.calls(`DELETE ${COURSE_API}/modules/${SECOND_MODULE_ID}/`)).toHaveLength(1),
    );
  });

  it('renombra y elimina grupos, y cierra la entrada con código', async () => {
    const api = mockApi({
      ...signedIn(teacher),
      [`GET ${COURSE_API}/`]: () => json(makeTeacherCourse()),
      [`GET ${COURSE_API}/students/`]: () => json([]),
      [`PATCH ${COURSE_API}/groups/${GROUP_ID}/`]: () =>
        json({ id: GROUP_ID, name: 'Grupo A1', student_count: 1 }),
      [`DELETE ${COURSE_API}/groups/${GROUP_ID}/`]: () => noContent(),
      [`PATCH ${COURSE_API}/`]: () => json(makeTeacherCourse({ join_enabled: false })),
    });
    const { user } = renderApp(`/app/courses/${COURSE_ID}?seccion=students`);

    expect(
      await screen.findByText('Todavía no hay estudiantes. Comparte el código del curso.'),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('checkbox', { name: 'Permitir entrar con el código' }));
    await waitFor(() => expect(api.calls(`PATCH ${COURSE_API}/`)).toHaveLength(1));
    expect(await bodyOf(api.calls(`PATCH ${COURSE_API}/`)[0])).toEqual({ join_enabled: false });
    await waitFor(() =>
      expect(
        screen.getByRole('checkbox', { name: 'Permitir entrar con el código' }),
      ).not.toBeChecked(),
    );

    await user.click(screen.getByRole('button', { name: 'Cambiar el nombre: Grupo A' }));
    const name = screen.getByDisplayValue('Grupo A');
    await user.clear(name);
    await user.type(name, 'Grupo A1');
    await user.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() =>
      expect(api.calls(`PATCH ${COURSE_API}/groups/${GROUP_ID}/`)).toHaveLength(1),
    );
    expect(await bodyOf(api.calls(`PATCH ${COURSE_API}/groups/${GROUP_ID}/`)[0])).toEqual({
      name: 'Grupo A1',
    });

    await user.click(screen.getByRole('button', { name: 'Eliminar el grupo: Grupo A' }));
    await user.click(screen.getByRole('button', { name: 'Sí, continuar' }));
    await waitFor(() =>
      expect(api.calls(`DELETE ${COURSE_API}/groups/${GROUP_ID}/`)).toHaveLength(1),
    );
  });

  it('las pestañas se recorren con el teclado', async () => {
    mockApi({
      ...signedIn(teacher),
      [`GET ${COURSE_API}/`]: () => json(makeTeacherCourse({ groups: [] })),
      [`GET ${COURSE_API}/students/`]: () => json([]),
      [`GET ${COURSE_API}/gradebook/`]: () => json({ items: [], students: [] }),
      [`GET ${COURSE_API}/statistics/`]: () =>
        json({
          students: 0,
          items: [],
          by_kind: [],
          by_system: [],
          by_region: [],
          frequent_errors: [],
        }),
    });
    const { user } = renderApp(`/app/courses/${COURSE_ID}`);

    const content = await screen.findByRole('tab', { name: 'Contenido' });
    content.focus();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('tab', { name: 'Estudiantes y grupos' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(screen.getByRole('tab', { name: 'Estudiantes y grupos' })).toHaveFocus();
    await user.keyboard('{End}');
    expect(screen.getByRole('tab', { name: 'Ajustes' })).toHaveAttribute('aria-selected', 'true');
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('tab', { name: 'Contenido' })).toHaveAttribute('aria-selected', 'true');
    await user.keyboard('{ArrowLeft}');
    expect(screen.getByRole('tab', { name: 'Ajustes' })).toHaveAttribute('aria-selected', 'true');
    await user.keyboard('{Home}');
    await user.keyboard('{ArrowRight}{ArrowRight}');
    // Sin grupos no hay filtro por grupo.
    expect(await screen.findByText('Todavía no hay estudiantes.')).toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: 'Grupo' })).not.toBeInTheDocument();
    await user.keyboard('{ArrowRight}');
    expect(await screen.findAllByText('Todavía no hay respuestas.')).toHaveLength(4);
  });
});

describe('vista del estudiante: estados de los elementos', () => {
  it('cerrado, sin intentos, resultados pendientes, suspenso y archivado', async () => {
    const closed = makeAssessmentItem({ is_open: false, due_at: '2026-01-01T10:00:00Z' });
    const exhausted = makeAssessmentItem({ id: 'e2', max_attempts: 1 });
    const hidden = makeAssessmentItem({ id: 'e3', results_visibility: 'AFTER_CLOSE' });
    const failed = makeAssessmentItem({ id: 'e4', max_attempts: null });
    const done = makeActivityItem({ id: 'e5' });
    mockApi({
      ...signedIn(),
      [`GET ${COURSE_API}/`]: () =>
        json(
          makeCourseDetail({
            status: 'ARCHIVED',
            my_group: null,
            groups: [],
            modules: [makeModule({ items: [closed, exhausted, hidden, failed, done] })],
          }),
        ),
      [`GET ${COURSE_API}/progress/`]: () =>
        json([
          { item: closed.id, attempts: 0, max_attempts: 2 },
          { item: 'e2', attempts: 1, max_attempts: 1, best_score: 90, passed: true },
          {
            item: 'e3',
            attempts: 1,
            max_attempts: 2,
            results_hidden: true,
            results_available_at: '2099-01-20T10:00:00Z',
          },
          { item: 'e4', attempts: 2, max_attempts: null, best_score: 20, passed: false },
          { item: 'e5', status: 'COMPLETED', late: true },
        ]),
    });
    renderApp(`/app/courses/${COURSE_ID}`);

    expect(await screen.findByText('Curso archivado: solo lectura.')).toBeInTheDocument();
    expect(await screen.findByText('El plazo está cerrado.')).toBeInTheDocument();
    expect(screen.getByText('No te quedan intentos.')).toBeInTheDocument();
    expect(screen.getByText(/^Intentos: 1 de 2 · Resultados el /)).toBeInTheDocument();
    expect(
      screen.getByText('2 intentos · Mejor resultado: 20 % · No aprobada'),
    ).toBeInTheDocument();
    expect(screen.getByText('Completada · Entregada con retraso')).toBeInTheDocument();
    expect(screen.getByText('Profesorado: Diego Ficticio')).toBeInTheDocument();
  });

  it('avisa si la evaluación no se puede empezar', async () => {
    mockApi({
      ...signedIn(),
      [`GET ${COURSE_API}/`]: () => json(makeCourseDetail()),
      [`GET ${COURSE_API}/progress/`]: () => json([]),
      [`POST ${COURSE_API}/items/${ASSESSMENT_ITEM_ID}/attempts/`]: () =>
        apiError(409, 'not_for_your_group', 'Este elemento no es para tu grupo.'),
    });
    const { user } = renderApp(`/app/courses/${COURSE_ID}`);

    await user.click(
      await screen.findByRole('button', { name: 'Empezar: [FICTICIO] Control del brazo' }),
    );
    expect(await screen.findByText('Este elemento no es para tu grupo.')).toBeInTheDocument();
  });
});

describe('administración institucional: filtros y páginas', () => {
  const API = `/api/v1/institutions/${INSTITUTION_ID}`;
  const admin = { ...testUser, roles: ['INSTITUTION_ADMIN' as const] };

  it('pagina los miembros, filtra por rol y muestra errores de la invitación', async () => {
    const many = Array.from({ length: 20 }, (_, index) =>
      makeMember({
        user: {
          id: `b2000000-0000-4000-8000-${String(index).padStart(12, '0')}`,
          first_name: `Persona ${index}`,
          last_name: 'Ficticia',
          email: `persona${index}@example.com`,
        },
      }),
    );
    const api = mockApi({
      ...signedIn(admin),
      [`GET ${API}/`]: () =>
        json(makeInstitution({ my_roles: ['INSTITUTION_ADMIN'], email_domains: ['example.com'] })),
      [`GET ${API}/members/`]: () => json({ count: 25, next: 'x', previous: null, results: many }),
      [`GET ${API}/invitations/`]: () => json([]),
      [`POST ${API}/invitations/`]: () =>
        apiError(400, 'invalid', 'Datos no válidos.', {
          email: ['Ese correo no es de la institución.'],
        }),
    });
    const { user } = renderApp(`/app/institutions/${INSTITUTION_ID}`);

    expect(await screen.findByText('Dominios de correo: example.com')).toBeInTheDocument();
    expect(await screen.findByText('Página 1 de 2')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Anterior' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Siguiente' }));
    await waitFor(() =>
      expect(new URL(api.calls(`GET ${API}/members/`).at(-1)!.url).searchParams.get('page')).toBe(
        '2',
      ),
    );
    await user.selectOptions(screen.getByRole('combobox', { name: 'Rol' }), 'Docente');
    await waitFor(() => {
      const last = new URL(api.calls(`GET ${API}/members/`).at(-1)!.url);
      expect(last.searchParams.get('role')).toBe('TEACHER');
      expect(last.searchParams.get('page')).toBe('1');
    });

    await user.click(screen.getByRole('tab', { name: 'Invitaciones' }));
    expect(await screen.findByText('No hay invitaciones.')).toBeInTheDocument();
    await user.type(
      screen.getByRole('textbox', { name: 'Correo electrónico' }),
      'otra@example.org',
    );
    await user.click(screen.getByRole('button', { name: 'Enviar la invitación' }));
    expect(await screen.findByText('Ese correo no es de la institución.')).toBeInTheDocument();
  });
});
