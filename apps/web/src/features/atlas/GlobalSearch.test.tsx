import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { ATLAS_IDS, makeSummary, page } from '../../test/anatomy';
import { apiError, json, mockApi } from '../../test/api';
import { currentPath, renderApp } from '../../test/render';

const results = [makeSummary(ATLAS_IDS.nerve), makeSummary(ATLAS_IDS.plexus)];

function searchApi(response = () => json(page(results))) {
  return mockApi({ 'GET /api/v1/anatomy/structures/': response });
}

/** El buscador de la cabecera (en la portada no hay otro). */
function combobox() {
  return screen.getByRole('combobox', { name: 'Buscar en el atlas' });
}

describe('buscador global', () => {
  it('sugiere estructuras al escribir y abre la elegida con el teclado', async () => {
    const api = searchApi();
    const { user, router } = renderApp('/');
    const input = combobox();
    expect(input).toHaveAttribute('aria-expanded', 'false');

    await user.type(input, 'ne');
    const list = await screen.findByRole('listbox', { name: 'Sugerencias del atlas' });
    await within(list).findByRole('option', { name: /Nervio de ejemplo/ });
    expect(input).toHaveAttribute('aria-expanded', 'true');
    expect(within(list).getAllByRole('option')).toHaveLength(3);
    expect(
      within(list).getByRole('option', { name: 'Ver todos los resultados de «ne»' }),
    ).toBeVisible();
    expect(
      screen.getByText('Sugerencias disponibles: 2. Usa las flechas para recorrerlas.'),
    ).toBeInTheDocument();
    const url = new URL(api.calls('GET /api/v1/anatomy/structures/')[0]?.url ?? '');
    expect(url.searchParams.get('search')).toBe('ne');
    expect(url.searchParams.get('page_size')).toBe('8');

    await user.keyboard('{ArrowDown}');
    const first = within(list).getAllByRole('option')[0];
    expect(first).toHaveAttribute('aria-selected', 'true');
    expect(input).toHaveAttribute('aria-activedescendant', first?.id);
    await user.keyboard('{Enter}');
    expect(currentPath(router)).toBe(`/atlas/structures/${ATLAS_IDS.nerve}`);
    expect(input).toHaveValue('');
  });

  it('Intro sin opción activa (o «Ver todos») abre la página de resultados', async () => {
    searchApi();
    const { user, router } = renderApp('/');
    await user.type(combobox(), 'plexo');
    await screen.findByRole('option', { name: /Plexo de ejemplo/ });
    await user.keyboard('{Enter}');
    expect(currentPath(router)).toBe('/atlas/search?q=plexo');

    await user.type(combobox(), 'nervio');
    await screen.findByRole('option', { name: 'Ver todos los resultados de «nervio»' });
    // Flecha arriba desde el principio salta a la última opción («Ver todos»).
    await user.keyboard('{ArrowUp}{Enter}');
    expect(currentPath(router)).toBe('/atlas/search?q=nervio');
  });

  it('se elige con el ratón y Escape cierra la lista y después borra el texto', async () => {
    searchApi();
    const { user, router } = renderApp('/');
    const input = combobox();
    await user.type(input, 'ple');
    await screen.findByRole('option', { name: /Plexo de ejemplo/ });
    await user.keyboard('{Escape}');
    expect(input).toHaveAttribute('aria-expanded', 'false');
    expect(input).toHaveValue('ple');
    await user.keyboard('{Escape}');
    expect(input).toHaveValue('');

    await user.type(input, 'ple');
    await user.click(await screen.findByRole('option', { name: /Plexo de ejemplo/ }));
    expect(currentPath(router)).toBe(`/atlas/structures/${ATLAS_IDS.plexus}`);
  });

  it('no busca con menos de dos caracteres y explica cuando no hay resultados', async () => {
    const api = searchApi(() => json(page([])));
    const { user } = renderApp('/');
    const input = combobox();
    await user.type(input, 'x');
    await user.keyboard('{ArrowDown}{Enter}');
    expect(input).toHaveAttribute('aria-expanded', 'false');
    expect(api.calls('GET /api/v1/anatomy/structures/')).toHaveLength(0);

    await user.type(input, 'yz');
    expect(
      await screen.findByText('No hay estructuras publicadas que coincidan con «xyz».'),
    ).toBeInTheDocument();
    // Solo queda «Ver todos».
    expect(screen.getAllByRole('option')).toHaveLength(1);
  });

  it('informa si la búsqueda falla', async () => {
    searchApi(() => apiError(400, 'bad_request', 'Petición no válida.'));
    const { user } = renderApp('/');
    await user.type(combobox(), 'nervio');
    await waitFor(() =>
      expect(screen.getByText('No se pudo completar la búsqueda.')).toBeInTheDocument(),
    );
  });
});
