import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { json, mockApi, notAuthenticated, sessionFor, testUser } from '../../test/api';
import { currentPath, renderApp } from '../../test/render';

describe('guards de rutas', () => {
  it('mientras se recupera la sesión muestra un indicador de carga', async () => {
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    mockApi({
      'POST /api/v1/auth/refresh/': async () => {
        await gate;
        return notAuthenticated();
      },
    });
    renderApp('/app');

    expect(screen.getByRole('status')).toHaveTextContent('Cargando…');
    release();
    expect(await screen.findByRole('heading', { name: 'Iniciar sesión' })).toBeInTheDocument();
  });

  it('un visitante que abre una ruta privada va al login con ?next=', async () => {
    mockApi();
    const { router } = renderApp('/app');

    expect(await screen.findByRole('heading', { name: 'Iniciar sesión' })).toBeInTheDocument();
    expect(currentPath(router)).toBe('/login?next=%2Fapp');
  });

  it('al recargar la página la sesión se recupera desde la cookie', async () => {
    mockApi({
      'POST /api/v1/auth/refresh/': () => json(sessionFor()),
      'GET /api/v1/users/me/': () => json(testUser),
    });
    const { router } = renderApp('/app');

    expect(await screen.findByRole('heading', { name: 'Hola, Ana' })).toBeInTheDocument();
    expect(currentPath(router)).toBe('/app');
  });

  it.each(['/login', '/register'])('con sesión iniciada, %s lleva al panel', async (path) => {
    mockApi({
      'POST /api/v1/auth/refresh/': () => json(sessionFor()),
      'GET /api/v1/users/me/': () => json(testUser),
    });
    const { router } = renderApp(path);

    expect(await screen.findByRole('heading', { name: 'Hola, Ana' })).toBeInTheDocument();
    expect(currentPath(router)).toBe('/app');
  });
});
