import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { apiError, json, mockApi, sessionFor, testUser } from '../../test/api';
import { renderApp } from '../../test/render';

describe('DashboardPage', () => {
  it('muestra los datos actuales de la cuenta (GET /users/me/)', async () => {
    const teacher = { ...testUser, roles: ['STUDENT', 'TEACHER'] as const };
    mockApi({
      'POST /api/v1/auth/refresh/': () => json(sessionFor()),
      'GET /api/v1/users/me/': () => json({ ...teacher, roles: [...teacher.roles] }),
    });
    renderApp('/app');

    expect(await screen.findByRole('heading', { name: 'Hola, Ana' })).toBeInTheDocument();
    expect(screen.getByText(testUser.email)).toBeInTheDocument();
    expect(screen.getByText('Estudiante')).toBeInTheDocument();
    expect(screen.getByText('Docente')).toBeInTheDocument();
    expect(screen.getByText('15 de enero de 2026')).toBeInTheDocument();
  });

  it('informa si no se pueden cargar los datos', async () => {
    mockApi({
      'POST /api/v1/auth/refresh/': () => json(sessionFor()),
      'GET /api/v1/users/me/': () =>
        apiError(403, 'permission_denied', 'No tienes permiso para realizar esta acción.'),
    });
    renderApp('/app');

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'No se pudieron cargar los datos de tu cuenta. No tienes permiso para realizar esta acción.',
    );
  });
});
