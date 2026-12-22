import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { page } from '../../test/anatomy';
import { json, mockApi, noContent, sessionFor, testUser } from '../../test/api';
import {
  INSTITUTION_ID,
  INVITATION_ID,
  makeCourseSummary,
  makeInstitution,
  makeInstitutionStatistics,
  makeInvitation,
  makeMember,
  STUDENT_ID,
} from '../../test/courses';
import { renderApp } from '../../test/render';

const API = `/api/v1/institutions/${INSTITUTION_ID}`;
const admin = { ...testUser, roles: ['INSTITUTION_ADMIN' as const] };
const signedIn = {
  'POST /api/v1/auth/refresh/': () => json(sessionFor(admin)),
  'GET /api/v1/users/me/': () => json(admin),
};
const adminInstitution = () => json(makeInstitution({ my_roles: ['INSTITUTION_ADMIN'] }));

async function bodyOf(request: Request | undefined): Promise<unknown> {
  return request ? await request.json() : undefined;
}

describe('administración institucional (/app/institutions/:id)', () => {
  it('lista, busca y cambia los roles de los miembros', async () => {
    const api = mockApi({
      ...signedIn,
      [`GET ${API}/`]: adminInstitution,
      [`GET ${API}/members/`]: () => json(page([makeMember()])),
      [`PATCH ${API}/members/${STUDENT_ID}/`]: () => json({ roles: ['STUDENT', 'TEACHER'] }),
    });
    const { user } = renderApp(`/app/institutions/${INSTITUTION_ID}`);

    expect(
      await screen.findByRole('heading', { name: '[FICTICIO] Universidad de Ejemplo', level: 1 }),
    ).toBeInTheDocument();
    expect(await screen.findByText('1 miembro')).toBeInTheDocument();
    const roles = screen.getByRole('group', { name: 'Roles de Ana Ficticia' });
    expect(within(roles).getByRole('checkbox', { name: 'Estudiante' })).toBeChecked();

    await user.click(within(roles).getByRole('checkbox', { name: 'Docente' }));
    await user.click(screen.getByRole('button', { name: 'Guardar los roles: Ana Ficticia' }));
    await waitFor(() => expect(api.calls(`PATCH ${API}/members/${STUDENT_ID}/`)).toHaveLength(1));
    expect(await bodyOf(api.calls(`PATCH ${API}/members/${STUDENT_ID}/`)[0])).toEqual({
      roles: ['STUDENT', 'TEACHER'],
    });

    await user.type(screen.getByRole('searchbox', { name: 'Buscar por nombre o correo' }), 'ana');
    await user.click(screen.getByRole('button', { name: 'Buscar por nombre o correo' }));
    await waitFor(() => {
      const last = new URL(api.calls(`GET ${API}/members/`).at(-1)!.url);
      expect(last.searchParams.get('search')).toBe('ana');
      expect(last.searchParams.get('page')).toBe('1');
    });
  });

  it('quita a un miembro después de confirmarlo', async () => {
    const api = mockApi({
      ...signedIn,
      [`GET ${API}/`]: adminInstitution,
      [`GET ${API}/members/`]: () => json(page([makeMember()])),
      [`DELETE ${API}/members/${STUDENT_ID}/`]: () => noContent(),
    });
    const { user } = renderApp(`/app/institutions/${INSTITUTION_ID}`);

    await user.click(
      await screen.findByRole('button', { name: 'Quitar de la institución: Ana Ficticia' }),
    );
    expect(screen.getByText(/saldrá de todos los cursos de la institución/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Sí, continuar' }));
    await waitFor(() => expect(api.calls(`DELETE ${API}/members/${STUDENT_ID}/`)).toHaveLength(1));
  });

  it('invita por correo y anula invitaciones pendientes', async () => {
    const api = mockApi({
      ...signedIn,
      [`GET ${API}/`]: adminInstitution,
      [`GET ${API}/invitations/`]: () =>
        json([makeInvitation({ email: 'pendiente.ficticia@example.com' })]),
      [`POST ${API}/invitations/`]: () =>
        json(makeInvitation({ email: 'nuevo.docente@example.com' }), 201),
      [`DELETE ${API}/invitations/${INVITATION_ID}/`]: () => noContent(),
    });
    const { user } = renderApp(`/app/institutions/${INSTITUTION_ID}?seccion=invitations`);

    expect(await screen.findByText('pendiente.ficticia@example.com')).toBeInTheDocument();
    await user.type(
      screen.getByRole('textbox', { name: 'Correo electrónico' }),
      'nuevo.docente@example.com',
    );
    await user.selectOptions(screen.getByRole('combobox', { name: 'Rol' }), 'Docente');
    await user.click(screen.getByRole('button', { name: 'Enviar la invitación' }));
    expect(
      await screen.findByText('Invitación enviada a nuevo.docente@example.com.'),
    ).toBeInTheDocument();
    expect(await bodyOf(api.calls(`POST ${API}/invitations/`)[0])).toEqual({
      email: 'nuevo.docente@example.com',
      role: 'TEACHER',
    });

    await user.click(
      screen.getByRole('button', { name: 'Anular: pendiente.ficticia@example.com' }),
    );
    await waitFor(() =>
      expect(api.calls(`DELETE ${API}/invitations/${INVITATION_ID}/`)).toHaveLength(1),
    );
  });

  it('muestra los cursos y las estadísticas agregadas', async () => {
    mockApi({
      ...signedIn,
      [`GET ${API}/`]: adminInstitution,
      [`GET ${API}/courses/`]: () => json([makeCourseSummary({ my_role: null })]),
      [`GET ${API}/statistics/`]: () => json(makeInstitutionStatistics()),
    });
    const { user } = renderApp(`/app/institutions/${INSTITUTION_ID}?seccion=courses`);

    expect(
      await screen.findByRole('link', { name: '[FICTICIO] Anatomía del miembro superior' }),
    ).toBeInTheDocument();
    expect(screen.getByText('1 docente · 12 estudiantes · 2 elementos')).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Estadísticas' }));
    expect(
      await screen.findByText(/la administración no ve el trabajo individual/),
    ).toBeInTheDocument();
    expect(screen.getByText('Estudiantes activos en los últimos 30 días')).toBeInTheDocument();
    expect(screen.getByText('9')).toBeInTheDocument();
    expect(screen.getByText('62,5 %')).toBeInTheDocument();
    expect(screen.getByText('71,2 %')).toBeInTheDocument();
  });

  it('sin el rol de administración no muestra la gestión', async () => {
    const api = mockApi({
      ...signedIn,
      [`GET ${API}/`]: () => json(makeInstitution({ my_roles: ['TEACHER'] })),
    });
    renderApp(`/app/institutions/${INSTITUTION_ID}`);

    expect(
      await screen.findByText('Solo la administración institucional gestiona la institución.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('tablist')).not.toBeInTheDocument();
    expect(api.calls(`GET ${API}/members/`)).toHaveLength(0);
  });
});
