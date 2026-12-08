import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { healthReport, json, mockApi } from '../../test/api';
import { renderApp } from '../../test/render';

const HEALTH = 'GET /api/v1/health/';

function row(label: string): HTMLElement {
  const item = screen.getByText(label).closest('li');
  if (!item) {
    throw new Error(`No se encontró la fila ${label}`);
  }
  return item;
}

describe('SystemStatusPage', () => {
  it('muestra el estado, la latencia y la versión de la API', async () => {
    mockApi();
    renderApp('/status');

    expect(await screen.findByText('0.1.0')).toBeInTheDocument();
    expect(within(row('API (Django)')).getByText('Operativo')).toBeInTheDocument();
    expect(within(row('Base de datos (PostgreSQL)')).getByText('1.2 ms')).toBeInTheDocument();
    expect(within(row('Caché y colas (Redis)')).getByText('Operativo')).toBeInTheDocument();
  });

  it('con un 503 indica qué dependencia falla', async () => {
    mockApi({
      [HEALTH]: () =>
        json(
          healthReport({
            status: 'error',
            checks: {
              database: { status: 'error', latency_ms: 2003.5 },
              cache: { status: 'ok', latency_ms: 0.4 },
            },
          }),
          503,
        ),
    });
    renderApp('/status');

    expect(await screen.findByText('Con fallos')).toBeInTheDocument();
    expect(within(row('Base de datos (PostgreSQL)')).getByText('Con fallos')).toBeInTheDocument();
    expect(within(row('Caché y colas (Redis)')).getByText('Operativo')).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'Estado del sistema: Con fallos' }),
    ).toBeInTheDocument();
  });

  it('si la API no responde lo indica', async () => {
    mockApi({
      [HEALTH]: () => {
        throw new TypeError('Failed to fetch');
      },
    });
    renderApp('/status');

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('No se pudo contactar con la API.');
    expect(alert).toHaveTextContent('No se pudo conectar con el servidor.');
  });

  it('el botón vuelve a comprobar el estado', async () => {
    const api = mockApi();
    const { user } = renderApp('/status');
    await screen.findByText('0.1.0');
    const requestsBefore = api.calls(HEALTH).length;

    await user.click(screen.getByRole('button', { name: 'Volver a comprobar' }));

    await expect.poll(() => api.calls(HEALTH).length).toBe(requestsBefore + 1);
  });
});
