import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { json, mockApi, sessionFor } from '../test/api';
import { renderApp } from '../test/render';

describe('rutas de la aplicación', () => {
  it('la portada ofrece registro e inicio de sesión al visitante', async () => {
    mockApi();
    renderApp('/');

    expect(
      screen.getByRole('heading', { name: 'Anatomía humana en 3D para la universidad' }),
    ).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'Crear una cuenta gratuita' })).toHaveAttribute(
      'href',
      '/register',
    );
    expect(screen.getByRole('link', { name: 'Ya tengo cuenta' })).toHaveAttribute('href', '/login');
  });

  it('con sesión iniciada la portada lleva al panel', async () => {
    mockApi({ 'POST /api/v1/auth/refresh/': () => json(sessionFor()) });
    renderApp('/');

    expect(await screen.findByRole('link', { name: 'Ir a mi panel' })).toHaveAttribute(
      'href',
      '/app',
    );
    expect(
      screen.queryByRole('link', { name: 'Crear una cuenta gratuita' }),
    ).not.toBeInTheDocument();
  });

  it('una ruta inexistente muestra la página 404', () => {
    mockApi();
    renderApp('/no-existe');

    expect(screen.getByRole('heading', { name: 'Página no encontrada' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Volver al inicio' })).toHaveAttribute('href', '/');
    expect(document.title).toBe('Página no encontrada · ANATOMY LAB 3D');
  });
});
