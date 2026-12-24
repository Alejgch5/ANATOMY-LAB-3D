import { screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { json, mockApi } from '../test/api';
import { renderApp } from '../test/render';

// Toda la aplicación como en `vite build --mode static` (ADR 0056).
vi.mock('./flag', () => ({ STATIC_EDITION: true }));

const INDEX = {
  format: 1,
  exported_on: '2026-12-24',
  shards: 64,
  assets_base_url: 'modelos',
  counts: { structures: 2427, terms: 5421, manifests: 5, activities: 5 },
};

describe('edición estática en la interfaz', () => {
  it('avisa de qué funciona, no ofrece cuentas y su pie no consulta al servidor', async () => {
    const api = mockApi();
    renderApp('/');

    expect(await screen.findByText(/Edición estática: funciona sin servidor/)).toBeInTheDocument();
    const header = screen.getByRole('banner');
    expect(within(header).queryByRole('link', { name: 'Iniciar sesión' })).toBeNull();
    expect(within(header).queryByRole('link', { name: 'Crear cuenta' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Abrir el visor 3D' })).toHaveAttribute(
      'href',
      '/viewer',
    );
    expect(screen.getByRole('link', { name: 'Edición estática' })).toHaveAttribute(
      'href',
      '/status',
    );
    // Sin sesión que recuperar ni estado del servidor que comprobar.
    expect(api.calls('GET /api/v1/health/')).toHaveLength(0);
    expect(api.calls('POST /api/v1/auth/refresh/')).toHaveLength(0);
  });

  it.each(['/login', '/register', '/reset-password', '/app/progress', '/app/courses'])(
    '%s explica que esa parte necesita el servidor',
    async (path) => {
      mockApi();
      renderApp(path);
      expect(
        await screen.findByRole('heading', { name: 'Esta función necesita el servidor' }),
      ).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'Explorar el atlas' })).toHaveAttribute(
        'href',
        '/atlas',
      );
    },
  );

  it('/status cuenta de cuándo es la copia de los datos y qué contiene', async () => {
    const api = mockApi();
    api.on('GET /datos/indice.json' as Parameters<typeof api.on>[0], () => json(INDEX));
    renderApp('/status');

    expect(
      await screen.findByText('Copia de los datos del 24 de diciembre de 2026.'),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        '2427 estructuras, 5421 términos del glosario, 5 modelos 3D y 5 actividades de aprendizaje.',
      ),
    ).toBeInTheDocument();
    expect(api.calls('GET /api/v1/health/')).toHaveLength(0);
  });
});
