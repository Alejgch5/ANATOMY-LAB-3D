import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { PREFERENCES_STORAGE_KEY } from '../stores/preferencesStore';
import { useSessionStore } from '../stores/sessionStore';
import { page } from '../test/anatomy';
import { json, mockApi, noContent, sessionFor, testUser } from '../test/api';
import { makeDashboard } from '../test/learning';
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

    await user.click(screen.getByRole('button', { name: /^EN/ }));

    expect(
      screen.getByRole('heading', { name: '3D human anatomy for universities' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^EN ?\(English\)$/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByRole('button', { name: /^ES ?\(Español\)$/ })).toHaveAttribute('lang', 'es');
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

  it('la navegación lleva al aprendizaje y a la biblioteca; con sesión, también al progreso', async () => {
    mockApi();
    const { unmount } = renderApp('/');
    const publicNav = screen.getByRole('navigation', { name: 'Navegación principal' });
    expect(within(publicNav).getByRole('link', { name: 'Aprendizaje' })).toHaveAttribute(
      'href',
      '/learning',
    );
    expect(within(publicNav).getByRole('link', { name: 'Biblioteca' })).toHaveAttribute(
      'href',
      '/library',
    );
    expect(within(publicNav).queryByRole('link', { name: 'Mi progreso' })).not.toBeInTheDocument();
    unmount();

    mockApi({
      'POST /api/v1/auth/refresh/': () => json(sessionFor()),
      'GET /api/v1/users/me/': () => json(testUser),
      'GET /api/v1/progress/dashboard/': () => json(makeDashboard()),
      'GET /api/v1/progress/activities/': () => json(page([])),
      'GET /api/v1/progress/structures/': () => json(page([])),
    });
    renderApp('/app/progress');
    const nav = screen.getByRole('navigation', { name: 'Navegación principal' });
    // «Mi panel» no queda marcado como página actual dentro de /app/progress.
    expect(await within(nav).findByRole('link', { name: 'Mi progreso' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(within(nav).getByRole('link', { name: 'Mi panel' })).not.toHaveAttribute('aria-current');
  });
});
