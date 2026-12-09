import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { PREFERENCES_STORAGE_KEY } from '../stores/preferencesStore';
import { useSessionStore } from '../stores/sessionStore';
import { json, mockApi, noContent, sessionFor, testUser } from '../test/api';
import { currentPath, renderApp } from '../test/render';

describe('MainLayout', () => {
  it('cambia el tema, lo aplica a <html> y lo recuerda', async () => {
    mockApi();
    const { user } = renderApp('/');

    expect(document.documentElement).toHaveClass('dark');
    await user.click(screen.getByRole('button', { name: 'Cambiar a tema claro' }));

    expect(document.documentElement).not.toHaveClass('dark');
    expect(screen.getByRole('button', { name: 'Cambiar a tema oscuro' })).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem(PREFERENCES_STORAGE_KEY) ?? '{}')).toMatchObject({
      state: { theme: 'light' },
    });
  });

  it('cambia el idioma de toda la interfaz', async () => {
    mockApi();
    const { user } = renderApp('/');

    await user.click(screen.getByRole('button', { name: 'Inglés' }));

    expect(
      screen.getByRole('heading', { name: '3D human anatomy for universities' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'English' })).toHaveAttribute('aria-pressed', 'true');
    expect(document.documentElement.lang).toBe('en');
  });

  it('cierra la sesión, la revoca en el servidor y vuelve al inicio', async () => {
    const api = mockApi({
      'POST /api/v1/auth/refresh/': () => json(sessionFor()),
      'GET /api/v1/users/me/': () => json(testUser),
      'POST /api/v1/auth/logout/': () => noContent(),
    });
    const { user, router } = renderApp('/app');

    await user.click(await screen.findByRole('button', { name: 'Cerrar sesión' }));

    expect(await screen.findByRole('link', { name: 'Iniciar sesión' })).toBeInTheDocument();
    expect(currentPath(router)).toBe('/');
    expect(api.calls('POST /api/v1/auth/logout/')).toHaveLength(1);
    expect(useSessionStore.getState().status).toBe('anonymous');
  });

  it('el pie de página resume el estado del sistema', async () => {
    mockApi();
    renderApp('/');

    expect(
      await screen.findByRole('link', { name: 'Estado del sistema: Operativo' }),
    ).toHaveAttribute('href', '/status');
  });

  it('ofrece un enlace para saltar al contenido principal', () => {
    mockApi();
    renderApp('/');

    expect(screen.getByRole('link', { name: 'Saltar al contenido principal' })).toHaveAttribute(
      'href',
      '#main-content',
    );
  });
});
