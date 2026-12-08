import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { apiError, json, mockApi } from '../../test/api';
import { renderApp } from '../../test/render';

const asset = {
  id: 'a0000000-0000-4000-8000-0000000000aa',
  title: '[FICTICIO] Modelo de ejemplo del brazo',
  type: 'MODEL',
  region: 'arm',
  layer: null,
  version: '1.0.0',
  files: [
    {
      lod: 'HIGH',
      format: 'GLB',
      url: '/dev-assets/a.glb',
      size_bytes: 188764,
      checksum_sha256: 'x',
      compression: '',
    },
    {
      lod: 'LOW',
      format: 'GLB',
      url: '/dev-assets/b.glb',
      size_bytes: 19832,
      checksum_sha256: 'y',
      compression: 'draco',
    },
  ],
  provenance: {
    code: 'PRV-FIC',
    license: '[FICTICIO] Licencia de prueba',
    license_url: '',
    attribution: '[FICTICIO] Modelo de prueba sin valor anatómico.',
  },
  is_fictitious: true,
};

describe('AssetListPage', () => {
  it('lista los modelos con su procedencia y el aviso de contenido ficticio', async () => {
    mockApi({ 'GET /api/v1/anatomy/assets/': () => json({ count: 1, results: [asset] }) });
    const { user, router } = renderApp('/viewer');

    expect(await screen.findByRole('heading', { name: asset.title })).toBeInTheDocument();
    expect(screen.getByText(/Modelo FICTICIO de prueba/)).toBeInTheDocument();
    expect(screen.getByText('HIGH, LOW')).toBeInTheDocument();
    expect(screen.getByText('203,7 KB')).toBeInTheDocument();
    expect(screen.getByText(asset.provenance.attribution)).toBeInTheDocument();
    await user.click(screen.getByRole('link', { name: 'Abrir en el visor' }));
    expect(router.state.location.pathname).toBe(`/viewer/${asset.id}`);
  });

  it('explica cómo crear el modelo ficticio cuando no hay ninguno', async () => {
    mockApi({ 'GET /api/v1/anatomy/assets/': () => json({ count: 0, results: [] }) });
    renderApp('/viewer');
    expect(await screen.findByText('Todavía no hay modelos 3D publicados.')).toBeInTheDocument();
    expect(screen.getByText(/seed_fictitious_content/)).toBeInTheDocument();
  });

  it('muestra el error si la lista no se puede cargar', async () => {
    mockApi({
      'GET /api/v1/anatomy/assets/': () => apiError(400, 'bad_request', 'Petición no válida.'),
    });
    renderApp('/viewer');
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'No se pudo cargar la lista de modelos.',
    );
  });

  it('el enlace del visor está en la navegación principal', async () => {
    mockApi({ 'GET /api/v1/anatomy/assets/': () => json({ count: 0, results: [] }) });
    renderApp('/');
    const navigation = await screen.findByRole('navigation', { name: 'Navegación principal' });
    expect(navigation).toHaveTextContent('Visor 3D');
  });
});
