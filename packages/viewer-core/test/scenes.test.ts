import { describe, expect, it } from 'vitest';

import { AnatomyViewer } from '../src/AnatomyViewer';
import { sanitizeScene, sceneStructureIds } from '../src/scene';
import {
  FakeControls,
  FakeElement,
  HIGH_URL,
  IDS,
  LOW_URL,
  makeCamera,
  makeFetch,
  makeManifest,
  makeParser,
  makeRenderer,
  makeScene,
} from './helpers';

const UNKNOWN = '99999999-9999-4999-8999-999999999999';

describe('sanitizeScene', () => {
  it('conserva solo lo válido de una escena recibida de la API', () => {
    expect(
      sanitizeScene({
        view: 'LEFT',
        focus: [IDS.muscle, IDS.muscle.toUpperCase(), 'no-es-un-uuid', 7],
        select: [IDS.nerve],
        hide: 'piel',
        isolate: { ids: [IDS.bone], mode: 'transparente' },
        dissection_level: 2,
        labels: 'all',
        zoom: 3,
      }),
    ).toEqual({
      view: 'LEFT',
      focus: [IDS.muscle],
      select: [IDS.nerve],
      isolate: { ids: [IDS.bone], mode: 'hide' },
      dissectionLevel: 2,
      labels: 'all',
    });
  });

  it('rechaza lo que no es una escena y acota la disección', () => {
    expect(sanitizeScene(null)).toBeNull();
    expect(sanitizeScene([IDS.skin])).toBeNull();
    expect(sanitizeScene({ view: 'FRONTAL', dissectionLevel: -1, labels: 'todas' })).toEqual({});
    expect(sanitizeScene({ dissectionLevel: 99 })).toEqual({ dissectionLevel: 20 });
    expect(sanitizeScene({ dissection_level: 1.5 })).toEqual({});
  });

  it('enumera las estructuras sin repetir', () => {
    expect(
      sceneStructureIds({
        focus: [IDS.muscle],
        select: [IDS.muscle, IDS.nerve],
        isolate: { ids: [IDS.bone], mode: 'ghost' },
      }),
    ).toEqual([IDS.muscle, IDS.nerve, IDS.bone]);
  });
});

async function loadedViewer() {
  const http = makeFetch({ [HIGH_URL]: {}, [LOW_URL]: {} });
  const viewer = new AnatomyViewer({ parser: makeParser(), fetch: http.fetch, now: () => 0 });
  const camera = makeCamera();
  const holder: { controls?: FakeControls } = {};
  viewer.attach({
    renderer: makeRenderer(),
    scene: makeScene(),
    camera,
    domElement: new FakeElement() as unknown as HTMLElement,
    devicePixelRatio: 1,
    createControls: (target) => {
      holder.controls = new FakeControls(target);
      return holder.controls;
    },
  });
  await viewer.loadManifest(makeManifest());
  const controls = holder.controls;
  if (!controls) throw new Error('Sin controles de cámara');
  return { viewer, controls };
}

describe('AnatomyViewer.applyScene', () => {
  it('parte del estado inicial y aplica ocultación, disección, selección y etiquetas', async () => {
    const { viewer } = await loadedViewer();
    viewer.hide([IDS.bone]);
    viewer.setDissectionLevel(3);

    const missing = await viewer.applyScene({
      hide: [IDS.skin, UNKNOWN],
      select: [IDS.muscle],
      dissectionLevel: 1,
      labels: 'all',
    });

    expect(missing).toEqual([UNKNOWN]);
    expect(viewer.state.hidden).toEqual([IDS.skin]); // el hueso vuelve a verse
    expect(viewer.state.dissectionLevel).toBe(1);
    expect(viewer.state.selection).toEqual([IDS.muscle]);
    expect(viewer.state.labels).toBe('all');
  });

  it('aísla y deshace todo al aplicar una escena vacía', async () => {
    const { viewer } = await loadedViewer();
    await viewer.applyScene({ isolate: { ids: [IDS.bone], mode: 'ghost' }, select: [IDS.bone] });
    expect(viewer.state.isolated).toEqual([IDS.bone]);
    expect(viewer.state.isolationMode).toBe('ghost');

    await viewer.applyScene({});

    expect(viewer.state.isolated).toBeNull();
    expect(viewer.state.selection).toEqual([]);
    expect(viewer.state.hidden).toEqual([]);
  });

  it('orienta la cámara con la vista y encuadra el foco, aunque esté oculto', async () => {
    const { viewer, controls } = await loadedViewer();
    controls.setLookAt.mockClear();
    controls.fitToBox.mockClear();

    await viewer.applyScene({ view: 'POSTERIOR', focus: [IDS.skin], hide: [IDS.skin] });
    expect(controls.setLookAt).toHaveBeenCalledTimes(1);
    expect(controls.fitToBox).not.toHaveBeenCalled();

    await viewer.applyScene({ focus: [IDS.bone] });
    expect(controls.fitToBox).toHaveBeenCalledTimes(1);
    // El nervio del manifiesto no tiene nodo en el modelo: no hay nada que encuadrar.
    expect(await viewer.applyScene({ focus: [IDS.nerve] })).toEqual([IDS.nerve]);
    expect(controls.fitToBox).toHaveBeenCalledTimes(1);

    controls.setLookAt.mockClear();
    controls.fitToBox.mockClear();
    await viewer.applyScene({ select: [IDS.muscle] }); // sin vista ni foco: la cámara no se mueve
    expect(controls.setLookAt).not.toHaveBeenCalled();
    expect(controls.fitToBox).not.toHaveBeenCalled();
  });
});
