import type * as ViewerCore from '@anatomy-lab/viewer-core';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { apiError, type RouteKey } from '../../test/api';
import { renderApp } from '../../test/render';
import { ASSET_ID, IDS, mockViewerApi, viewerManifest } from '../../test/viewer';
import type * as Device from './device';
import { hasWebGL } from './device';
import { useViewerPreferences } from './viewerPreferences';

vi.mock('./ViewerCanvas', async () => {
  const { FakeViewerCanvas } = await import('../../test/viewer');
  return { ViewerCanvas: FakeViewerCanvas };
});

vi.mock('@anatomy-lab/viewer-core', async (importOriginal) => {
  const actual = await importOriginal<typeof ViewerCore>();
  const { fakeParser } = await import('../../test/viewer');
  return { ...actual, createGltfParser: () => fakeParser() };
});

vi.mock('./device', async (importOriginal) => {
  const actual = await importOriginal<typeof Device>();
  return { ...actual, hasWebGL: vi.fn(() => true) };
});

const initialPreferences = useViewerPreferences.getInitialState();

beforeEach(() => {
  useViewerPreferences.setState(initialPreferences, true);
  vi.mocked(hasWebGL).mockReturnValue(true);
});

/** Botón de una estructura en la lista (no el de «Añadir… a la comparación»). */
function structureButton(name: string) {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return screen.getByRole('button', { name: new RegExp(`^${escaped}`) });
}

async function openViewer(path = `/viewer/${ASSET_ID}?calidad=alta`) {
  const view = renderApp(path);
  await waitFor(
    () => expect(structureButton('[FICTICIO] Músculo de ejemplo')).toBeInTheDocument(),
    {
      timeout: 3000,
    },
  );
  return view;
}

describe('ViewerPage', () => {
  it('carga el modelo y muestra título, aviso de contenido ficticio, procedencia y estructuras', async () => {
    mockViewerApi();
    await openViewer();
    expect(
      screen.getByRole('heading', { name: '[FICTICIO] Modelo de prueba' }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Modelo FICTICIO de prueba/)).toBeInTheDocument();
    expect(screen.getByText(/Licencia de prueba/)).toBeInTheDocument();
    expect(
      screen.getByRole('application', { name: 'Modelo 3D: [FICTICIO] Modelo de prueba' }),
    ).toBeInTheDocument();
    expect(screen.getByText('4 de 4 estructuras')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Región: Brazo' })).toHaveAttribute(
      'href',
      '/atlas/regions/arm',
    );
    await waitFor(() => expect(screen.getByText('Detalle: HIGH')).toBeInTheDocument());
    expect(document.title).toContain('Visor 3D: [FICTICIO] Modelo de prueba');
  });

  it('selecciona desde la lista, informa y permite ocultar, mostrar, aislar y encuadrar', async () => {
    mockViewerApi();
    const { user } = await openViewer();
    await user.click(structureButton('[FICTICIO] Músculo de ejemplo'));

    const panel = await screen.findByRole('heading', {
      name: '[FICTICIO] Músculo de ejemplo',
      level: 3,
    });
    const details = panel.closest('div')?.parentElement as HTMLElement;
    expect(within(details).getByText('Musculus fictus')).toBeInTheDocument();
    expect(await screen.findByText('[FICTICIO] Descripción de prueba.')).toBeInTheDocument();
    expect(screen.getByText('Seleccionado: [FICTICIO] Músculo de ejemplo.')).toBeInTheDocument();
    // Ficha compacta: secciones del músculo con datos y enlace a la ficha completa.
    expect(screen.getByRole('heading', { name: 'Origen', level: 4 })).toBeInTheDocument();
    expect(screen.getByText('[FICTICIO] Acción de prueba.')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Variaciones' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Abrir la ficha completa' })).toHaveAttribute(
      'href',
      `/atlas/structures/${IDS.muscle}`,
    );

    await user.click(screen.getByRole('button', { name: 'Ocultar' }));
    expect(screen.getByText('Oculta.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Mostrar en el modelo' }));
    expect(screen.queryByText('Oculta.')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Aislar (resto translúcido)' }));
    await user.click(screen.getByRole('button', { name: 'Quitar el aislamiento' }));
    await user.click(screen.getByRole('button', { name: 'Aislar' }));
    expect(screen.getByRole('button', { name: 'Quitar el aislamiento' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Encuadrar' }));
    fireEvent.change(screen.getByLabelText('Opacidad: 100 %'), { target: { value: '40' } });
    expect(screen.getByLabelText('Opacidad: 40 %')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Quitar la selección' }));
    expect(screen.queryByRole('heading', { level: 3 })).not.toBeInTheDocument();
  });

  it('busca y filtra por sistema y región', async () => {
    mockViewerApi();
    const { user } = await openViewer();
    await user.type(screen.getByLabelText('Buscar estructura'), 'hueso');
    expect(screen.getByText('1 de 4 estructuras')).toBeInTheDocument();
    await user.clear(screen.getByLabelText('Buscar estructura'));
    await waitFor(() =>
      expect(screen.getByRole('option', { name: 'Sistema muscular' })).toBeInTheDocument(),
    );
    await user.selectOptions(screen.getByLabelText('Sistema'), 'muscular');
    expect(screen.getByText('1 de 4 estructuras')).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText('Región'), 'forearm');
    expect(screen.getByText('Ninguna estructura coincide con la búsqueda.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Mostrar todo' }));
    expect(screen.getByText('4 de 4 estructuras')).toBeInTheDocument();
  });

  it('compara estructuras con sus colores y una tabla', async () => {
    mockViewerApi();
    const { user } = await openViewer();
    await user.click(structureButton('[FICTICIO] Músculo de ejemplo'));
    await user.click(
      screen.getByRole('button', { name: 'Añadir [FICTICIO] Hueso de ejemplo A a la comparación' }),
    );
    expect(screen.getByText('Comparando 2 estructuras')).toBeInTheDocument();
    expect(screen.getByRole('table')).toHaveTextContent('Hueso');
    expect(
      screen.getByText(
        /Comparando: \[FICTICIO\] Músculo de ejemplo, \[FICTICIO\] Hueso de ejemplo A/,
      ),
    ).toBeInTheDocument();
    await user.click(
      screen.getByRole('button', {
        name: 'Quitar [FICTICIO] Hueso de ejemplo A de la comparación',
      }),
    );
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('muestra las relaciones publicadas y las resalta en el modelo', async () => {
    mockViewerApi();
    const { user } = await openViewer();
    await user.click(structureButton('[FICTICIO] Músculo de ejemplo'));
    const toggle = await screen.findByLabelText(
      /Resaltar las relaciones en el modelo \(2 en este modelo\)/,
    );
    // La relación topográfica no es de ninguna sección del músculo: va a «Relaciones».
    expect(screen.getByRole('link', { name: '[FICTICIO] Arteria de ejemplo' })).toHaveAttribute(
      'href',
      `/atlas/structures/${IDS.outside}`,
    );
    expect(screen.getByText(/no está en este modelo/)).toBeInTheDocument();
    await user.click(toggle);
    expect(toggle).toBeChecked();
    const section = screen.getByRole('button', { name: 'Resaltar en el modelo: Inervación' });
    await user.click(section);
    expect(section).toHaveAttribute('aria-pressed', 'true');
    expect(toggle).not.toBeChecked();
    await user.click(section);
    expect(section).toHaveAttribute('aria-pressed', 'false');
    await user.click(screen.getByRole('button', { name: '[FICTICIO] Hueso de ejemplo A' }));
    expect(
      screen.getByRole('heading', { name: '[FICTICIO] Hueso de ejemplo A', level: 3 }),
    ).toBeInTheDocument();
  });

  it('capas y disección virtual', async () => {
    mockViewerApi();
    const { user } = await openViewer();
    await user.click(screen.getByRole('tab', { name: 'Capas' }));
    const skin = screen.getByRole('checkbox', { name: 'Piel' });
    await user.click(skin);
    expect(skin).not.toBeChecked();
    fireEvent.change(screen.getByLabelText('Opacidad de la capa Huesos'), {
      target: { value: '50' },
    });
    expect(screen.getByLabelText('Opacidad de la capa Huesos')).toHaveValue('50');
    fireEvent.change(screen.getByLabelText(/Capas retiradas/), { target: { value: '2' } });
    expect(screen.getByText('Capas retiradas: 2 de 4')).toBeInTheDocument();
    expect(screen.getAllByText('retirada')).toHaveLength(2);
    expect(screen.getByText(/pendiente de revisión anatómica/)).toBeInTheDocument();
  });

  it('herramientas: vistas, planos, cámara, etiquetas y restablecer', async () => {
    mockViewerApi();
    const { user } = await openViewer();
    await user.click(screen.getByRole('tab', { name: 'Herramientas' }));
    for (const view of ['Anterior', 'Posterior', 'Lateral izquierda', 'Superior']) {
      await user.click(screen.getByRole('button', { name: view }));
    }
    await user.click(
      within(screen.getByRole('tabpanel')).getByRole('button', { name: 'Encuadrar todo' }),
    );
    await user.click(screen.getByRole('checkbox', { name: 'Corte Sagital' }));
    fireEvent.change(screen.getByLabelText('Posición del corte Sagital'), {
      target: { value: '25' },
    });
    await user.click(screen.getByRole('checkbox', { name: 'Conservar la otra mitad (Sagital)' }));
    expect(
      screen.getByRole('checkbox', { name: 'Conservar la otra mitad (Sagital)' }),
    ).toBeChecked();
    await user.click(screen.getByRole('button', { name: 'Quitar los cortes' }));
    expect(screen.getByRole('checkbox', { name: 'Corte Sagital' })).not.toBeChecked();
    fireEvent.change(screen.getByLabelText('Campo de visión: 45°'), { target: { value: '60' } });
    expect(screen.getByLabelText('Campo de visión: 60°')).toBeInTheDocument();
    await user.click(screen.getByRole('checkbox', { name: 'Animar los movimientos de la cámara' }));
    expect(useViewerPreferences.getState().animateCamera).toBe(false);
    await user.click(screen.getByRole('radio', { name: 'Todas' }));
    expect(useViewerPreferences.getState().labels).toBe('all');
    await user.click(screen.getByRole('button', { name: 'Restablecer el modelo' }));
  });

  it('rendimiento: calidad, calidad automática, métricas y exportación', async () => {
    mockViewerApi();
    const createObjectURL = vi.fn(() => 'blob:metricas');
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn() }));
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);
    const { user } = await openViewer();
    await user.click(screen.getByRole('tab', { name: 'Rendimiento' }));
    expect(screen.getByRole('radio', { name: 'Alta' })).toBeChecked();
    expect(screen.getByText('Triángulos')).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: 'Baja' }));
    expect(useViewerPreferences.getState().quality).toBe('LOW');
    await user.click(
      await screen.findByRole('button', { name: 'Cargar el nivel de detalle de esta calidad' }),
    );
    await waitFor(() => expect(screen.getByText('Detalle: LOW')).toBeInTheDocument());
    await user.click(screen.getByRole('checkbox', { name: /Reducir la calidad automáticamente/ }));
    expect(useViewerPreferences.getState().autoQuality).toBe(false);
    await user.click(screen.getByRole('button', { name: 'Exportar las métricas (JSON)' }));
    expect(createObjectURL).toHaveBeenCalled();
    expect(click).toHaveBeenCalled();
  });

  it('al pulsar un lado de una estructura par, la ficha dice cuál', async () => {
    // El nodo del nervio hace de instancia derecha del músculo (estructura par).
    const base = viewerManifest();
    const muscle = base.nodes.find((item) => item.node === 'muscle_example_L');
    if (!muscle) throw new Error('falta el músculo de prueba');
    mockViewerApi(
      viewerManifest({
        nodes: [
          ...base.nodes.filter((item) => item.node !== 'nerve_example_L'),
          { ...muscle, node: 'nerve_example_L', laterality: 'RIGHT' },
        ],
      }),
    );
    const { user } = await openViewer();
    // La piel envuelve todo el modelo de prueba: se oculta para llegar al músculo.
    await user.click(structureButton('[FICTICIO] Piel de ejemplo'));
    await user.click(screen.getByRole('button', { name: 'Ocultar' }));
    const canvas = screen.getByTestId('fake-canvas');
    vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue(
      DOMRect.fromRect({ x: 0, y: 0, width: 100, height: 100 }),
    );
    // Cámara en z = 5 y 45°: x = +0,4 m cae en el píxel 60 y x = −0,4 m, en el 40.
    const clickAt = (clientX: number) => {
      fireEvent.pointerDown(canvas, { pointerId: 1, button: 0, clientX, clientY: 50 });
      fireEvent.pointerUp(canvas, { pointerId: 1, button: 0, clientX, clientY: 50 });
    };

    act(() => clickAt(60));
    expect(await screen.findByText('Lado pulsado')).toBeInTheDocument();
    expect(screen.getByText('Izquierdo')).toBeInTheDocument();
    act(() => clickAt(40));
    expect(await screen.findByText('Derecho')).toBeInTheDocument();
    await user.click(structureButton('[FICTICIO] Músculo de ejemplo'));
    expect(screen.queryByText('Lado pulsado')).not.toBeInTheDocument();
  });

  it('el teclado del lienzo quita la selección con Escape', async () => {
    mockViewerApi();
    const { user } = await openViewer();
    await user.click(structureButton('[FICTICIO] Hueso de ejemplo A'));
    const canvas = screen.getByRole('application');
    act(() => canvas.focus());
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('heading', { level: 3 })).not.toBeInTheDocument();
    await user.keyboard('{ArrowLeft}');
  });

  it('las pestañas se recorren con las flechas', async () => {
    mockViewerApi();
    const { user } = await openViewer();
    const first = screen.getByRole('tab', { name: 'Estructuras' });
    act(() => first.focus());
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('tab', { name: 'Capas' })).toHaveAttribute('aria-selected', 'true');
    await user.keyboard('{End}');
    expect(screen.getByRole('tab', { name: 'Rendimiento' })).toHaveFocus();
    await user.keyboard('{Home}');
    expect(screen.getByRole('tab', { name: 'Estructuras' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await user.keyboard('{ArrowLeft}');
    expect(screen.getByRole('tab', { name: 'Rendimiento' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await user.keyboard('a');
  });

  it('el enlace ?estructura= selecciona el nervio: trayecto, recorrido y músculos que inerva', async () => {
    mockViewerApi();
    const { user } = await openViewer(`/viewer/${ASSET_ID}?estructura=${IDS.nerve}`);
    expect(
      await screen.findByRole('heading', { name: '[FICTICIO] Nervio de ejemplo', level: 3 }),
    ).toBeInTheDocument();
    expect(await screen.findByText('[FICTICIO] Trayecto de prueba.')).toBeInTheDocument();
    expect(screen.getByText('Mixto')).toBeInTheDocument();

    const course = screen.getByRole('button', { name: 'Ver el recorrido en el modelo' });
    await user.click(course);
    expect(course).toHaveAttribute('aria-pressed', 'true');
    await user.click(course);
    expect(course).toHaveAttribute('aria-pressed', 'false');

    // Territorio motor: el músculo inervado se selecciona en el modelo.
    expect(screen.getByRole('heading', { name: 'Territorio motor', level: 4 })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '[FICTICIO] Músculo de ejemplo' }));
    expect(
      await screen.findByRole('heading', { name: '[FICTICIO] Músculo de ejemplo', level: 3 }),
    ).toBeInTheDocument();
  });

  it('avisa si la estructura del enlace no está en el modelo', async () => {
    mockViewerApi();
    await openViewer(`/viewer/${ASSET_ID}?estructura=${IDS.outside}`);
    expect(
      await screen.findByText('La estructura del enlace no aparece en este modelo.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 3 })).not.toBeInTheDocument();
  });

  it('árbol anatómico: regiones plegables con las estructuras del modelo', async () => {
    mockViewerApi();
    const { user } = await openViewer();
    await user.click(screen.getByRole('button', { name: 'Árbol anatómico' }));
    const tree = screen.getByRole('list', { name: 'Árbol anatómico' });
    const arm = within(tree).getByRole('button', { name: /Brazo/ });
    expect(arm).toHaveAttribute('aria-expanded', 'true');
    await user.click(within(tree).getByRole('button', { name: /^\[FICTICIO\] Nervio de ejemplo/ }));
    expect(
      await screen.findByRole('heading', { name: '[FICTICIO] Nervio de ejemplo', level: 3 }),
    ).toBeInTheDocument();
    await user.click(arm);
    expect(arm).toHaveAttribute('aria-expanded', 'false');
    expect(within(tree).queryByRole('button', { name: /Nervio/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Lista' }));
    expect(screen.queryByRole('list', { name: 'Árbol anatómico' })).not.toBeInTheDocument();
  });

  it('barra inferior: acercar, alejar, encuadrar, enfocar y vistas', async () => {
    mockViewerApi();
    const { user } = await openViewer();
    const toolbar = screen.getByRole('toolbar', { name: 'Herramientas rápidas' });
    expect(within(toolbar).getByRole('button', { name: 'Encuadrar la selección' })).toBeDisabled();
    await user.click(within(toolbar).getByRole('button', { name: 'Acercar' }));
    await user.click(within(toolbar).getByRole('button', { name: 'Alejar' }));
    await user.click(within(toolbar).getByRole('button', { name: 'Encuadrar todo' }));
    await user.click(structureButton('[FICTICIO] Hueso de ejemplo A'));
    const focus = within(toolbar).getByRole('button', { name: 'Encuadrar la selección' });
    expect(focus).toBeEnabled();
    await user.click(focus);
    const view = within(toolbar).getByLabelText('Vista');
    await user.selectOptions(view, 'POSTERIOR');
    expect(view).toHaveValue('');
  });

  it('informa de un error de carga del archivo y permite reintentar', async () => {
    const api = mockViewerApi(
      viewerManifest({
        asset: { ...viewerManifest().asset, files: [] },
      }),
    );
    renderApp(`/viewer/${ASSET_ID}`);
    expect(await screen.findByText('El modelo no tiene archivos disponibles.')).toBeInTheDocument();
    const user = (await import('@testing-library/user-event')).default.setup();
    await user.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(api.calls(`GET /api/v1/anatomy/assets/${ASSET_ID}/manifest/` as RouteKey)).toHaveLength(
      1,
    );
  });

  it('explica cuándo el modelo no existe, cuándo falla el manifiesto y cuándo falta WebGL', async () => {
    const api = mockViewerApi();
    api.on(`GET /api/v1/anatomy/assets/${ASSET_ID}/manifest/` as RouteKey, () =>
      apiError(404, 'not_found', 'No encontrado.'),
    );
    const notFound = renderApp(`/viewer/${ASSET_ID}`);
    expect(
      await screen.findByText('Este modelo no existe o ya no está publicado.'),
    ).toBeInTheDocument();
    notFound.unmount();

    api.on(`GET /api/v1/anatomy/assets/${ASSET_ID}/manifest/` as RouteKey, () =>
      apiError(400, 'bad_request', 'Petición no válida.'),
    );
    const failing = renderApp(`/viewer/${ASSET_ID}`);
    expect(
      await screen.findByText(/No se pudo cargar el manifiesto del modelo/),
    ).toBeInTheDocument();
    failing.unmount();

    vi.mocked(hasWebGL).mockReturnValue(false);
    renderApp(`/viewer/${ASSET_ID}`);
    expect(await screen.findByText(/no admite WebGL/)).toBeInTheDocument();
  });
});
