import { render, screen } from '@testing-library/react';
import { createMemoryRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { describe, expect, it, vi } from 'vitest';

import { RouteErrorPage } from './RouteErrorPage';

function BrokenPage(): never {
  throw new Error('Fallo simulado de la interfaz');
}

describe('RouteErrorPage', () => {
  it('muestra un aviso sin detalles internos y registra el error', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const router = createMemoryRouter([
      { path: '/', element: <BrokenPage />, errorElement: <RouteErrorPage /> },
    ]);

    render(<RouterProvider router={router} />);

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Se produjo un error inesperado.');
    expect(alert).not.toHaveTextContent('Fallo simulado');
    expect(screen.getByRole('link', { name: 'Volver al inicio' })).toHaveAttribute('href', '/');
    expect(consoleError).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'Fallo simulado de la interfaz' }),
    );
  });
});
