import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { page } from '../../test/anatomy';
import { json, mockApi, type RouteKey } from '../../test/api';
import {
  imageAsset,
  makeCitedSource,
  makeCitedSourceDetail,
  makeTerm,
  REFS,
  SLUGS,
  SOURCE_ID,
} from '../../test/learning';
import { currentPath, renderApp } from '../../test/render';

const TERMS = 'GET /api/v1/anatomy/terms/';
const INDEX = 'GET /api/v1/anatomy/terms/index/';
const ASSETS = 'GET /api/v1/anatomy/assets/';
const SOURCES = 'GET /api/v1/references/sources/';

const terms = [
  makeTerm('[FICTICIO] Músculo de ejemplo'),
  makeTerm('[FICTICIO] ME', { type: 'ABBREVIATION' }),
  makeTerm('[FICTITIOUS] Example nerve', { language: 'en', structure: REFS.nerve }),
];

function libraryApi() {
  return mockApi({
    [INDEX]: () =>
      json([
        { letter: 'e', count: 1 },
        { letter: 'm', count: 2 },
      ]),
    [TERMS]: (request) => {
      const letter = new URL(request.url).searchParams.get('letter');
      const results = letter === 'e' ? terms.slice(2) : terms;
      return json(page(results));
    },
    [ASSETS]: () => json(page([imageAsset])),
    [SOURCES]: () => json(page([makeCitedSource()])),
    [`GET /api/v1/references/sources/${SOURCE_ID}/` as RouteKey]: () =>
      json(makeCitedSourceDetail()),
  });
}

describe('biblioteca (/library)', () => {
  it('el glosario lista los términos con su idioma y tipo, y enlaza con la ficha', async () => {
    libraryApi();
    renderApp('/library');

    expect(await screen.findByText('3 términos')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Glosario' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('[FICTICIO] ME')).toHaveAttribute('lang', 'es');
    expect(screen.getByText(/Español · Abreviatura/)).toBeInTheDocument();
    expect(screen.getByText('[FICTITIOUS] Example nerve')).toHaveAttribute('lang', 'en');
    expect(
      screen.getAllByRole('link', { name: 'Ficha: [FICTICIO] Músculo de ejemplo' })[0],
    ).toHaveAttribute('href', `/atlas/structures/${REFS.muscle.id}`);
    expect(document.title).toContain('Biblioteca');
  });

  it('el índice alfabético solo activa las letras con términos y filtra por ellas', async () => {
    const api = libraryApi();
    const { user } = renderApp('/library');
    await screen.findByText('3 términos');

    expect(screen.getByRole('button', { name: 'a' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'e' }));

    expect(await screen.findByText('1 término')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'e' })).toHaveAttribute('aria-pressed', 'true');
    const url = new URL(api.calls(TERMS).at(-1)?.url ?? 'http://x');
    expect(url.searchParams.get('letter')).toBe('e');
  });

  it('busca en todo el glosario (la búsqueda ignora la letra) y por idioma', async () => {
    const api = libraryApi();
    const { user } = renderApp('/library');
    await screen.findByText('3 términos');

    await user.click(screen.getByRole('button', { name: 'm' }));
    await user.selectOptions(screen.getByRole('combobox', { name: 'Idioma' }), 'Latín');
    await user.type(screen.getByLabelText('Buscar un término'), 'ejemplo');

    await waitFor(() => {
      const url = new URL(api.calls(TERMS).at(-1)?.url ?? 'http://x');
      expect(url.searchParams.get('search')).toBe('ejemplo');
      expect(url.searchParams.get('language')).toBe('la');
      expect(url.searchParams.has('letter')).toBe(false);
    });
    const index = new URL(api.calls(INDEX).at(-1)?.url ?? 'http://x');
    expect(index.searchParams.get('language')).toBe('la');
  });

  it('las imágenes muestran su texto alternativo, su licencia y su atribución', async () => {
    const api = libraryApi();
    renderApp('/library?seccion=images');

    expect(
      await screen.findByRole('img', { name: '[FICTICIO] Esquema de rectángulos de colores' }),
    ).toBeInTheDocument();
    expect(screen.getByText('[FICTICIO] Pie de la imagen de prueba.')).toBeInTheDocument();
    expect(
      screen.getByText(
        'Licencia: [FICTICIO] Licencia de prueba · Atribución: [FICTICIO] Imagen de prueba sin valor anatómico.',
      ),
    ).toBeInTheDocument();
    // Solo se piden imágenes: los modelos 3D no son parte de la biblioteca.
    const url = new URL(api.calls(ASSETS)[0]?.url ?? 'http://x');
    expect(url.searchParams.get('type')).toBe('IMAGE');
  });

  it('la bibliografía resume dónde se cita cada fuente y lo despliega', async () => {
    const api = libraryApi();
    const { user } = renderApp('/library?seccion=bibliography');

    expect(
      await screen.findByText('Citas: 12 en estructuras · 1 en relaciones · 4 en actividades'),
    ).toBeInTheDocument();
    const toggle = screen.getByRole('button', { name: 'Ver dónde se cita' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(api.calls(`GET /api/v1/references/sources/${SOURCE_ID}/` as RouteKey)).toHaveLength(0);

    await user.click(toggle);

    expect(
      await screen.findByRole('link', { name: '[FICTICIO] Lección de ejemplo del brazo' }),
    ).toHaveAttribute('href', `/learning/lessons/${SLUGS.LESSON}`);
    expect(screen.getByRole('link', { name: '[FICTICIO] Músculo de ejemplo' })).toHaveAttribute(
      'href',
      `/atlas/structures/${REFS.muscle.id}`,
    );
    expect(screen.getByRole('button', { name: 'Ocultar dónde se cita' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
  });

  it('las pestañas siguen el patrón de teclado de WAI-ARIA y se reflejan en la dirección', async () => {
    libraryApi();
    const { user, router } = renderApp('/library');
    await screen.findByText('3 términos');

    screen.getByRole('tab', { name: 'Glosario' }).focus();
    await user.keyboard('{ArrowRight}');

    expect(screen.getByRole('tab', { name: 'Imágenes' })).toHaveFocus();
    expect(screen.getByRole('tab', { name: 'Imágenes' })).toHaveAttribute('aria-selected', 'true');
    expect(currentPath(router)).toBe('/library?seccion=images');

    await user.keyboard('{End}');
    expect(screen.getByRole('tab', { name: 'Bibliografía' })).toHaveFocus();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('tab', { name: 'Glosario' })).toHaveFocus();
    expect(currentPath(router)).toBe('/library?seccion=glossary');
  });
});
