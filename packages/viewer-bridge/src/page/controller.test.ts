import {
  Emitter,
  initialState,
  LoadError,
  type StructureEntry,
  type ViewerEvents,
  ViewerStore,
} from '@anatomy-lab/viewer-core';
import { describe, expect, it, vi } from 'vitest';

import type { BridgeEvent } from '../protocol';
import { BridgeController, summarize } from './controller';

const A = '9897a9b1-c4a1-47d2-996a-af84986e136f';
const B = 'ff27d2f4-5a32-4e43-90f8-3b36b871f2db';

const MANIFEST = {
  manifest_version: 1,
  asset: {
    id: A,
    title: 'Modelo',
    version: '1.0.0',
    region: null,
    layer: null,
    lods: ['LOW'],
    files: [],
  },
  nodes: [],
} as const;

function entry(id: string, layer: StructureEntry['layer']): StructureEntry {
  return {
    id,
    code: id.slice(0, 4),
    name: { es: id, en: id, la: '' },
    type: 'BONE',
    layer,
    lateralities: ['NOT_APPLICABLE'],
    systems: [],
    regions: [],
    version: 1,
    nodes: [],
  };
}

function setup(readJson: (url: string) => Promise<unknown> = () => Promise.resolve(null)) {
  const store = new ViewerStore(initialState('LOW'));
  const events = new Emitter<ViewerEvents>();
  const viewer = {
    store,
    events,
    loadManifest: vi.fn(() => {
      store.update({
        status: 'ready',
        asset: {
          id: A,
          title: 'Modelo',
          version: '1.0.0',
          lod: 'LOW',
          fictitious: false,
          license: 'CC BY 4.0',
          licenseUrl: null,
          attribution: '',
        },
      });
      return Promise.resolve();
    }),
    select: vi.fn(),
    setSelection: vi.fn((ids: readonly string[]) => store.update({ selection: [...ids] })),
    frameStructures: vi.fn(() => Promise.resolve()),
    frameAll: vi.fn(() => Promise.resolve()),
    hide: vi.fn(),
    show: vi.fn(),
    showAll: vi.fn(),
    isolate: vi.fn(),
    clearIsolation: vi.fn(),
    setLayerVisible: vi.fn(),
    setLayerOpacity: vi.fn(),
    setView: vi.fn(() => Promise.resolve()),
    applyScene: vi.fn(() => Promise.resolve<string[]>([])),
    resetAll: vi.fn(),
  };
  const posted: BridgeEvent[] = [];
  let clock = 0;
  const controller = new BridgeController({
    viewer,
    readJson,
    post: (event) => posted.push(event),
    now: () => (clock += 50),
  });
  return { viewer, store, events, posted, controller };
}

const ofType = <T extends BridgeEvent['type']>(posted: BridgeEvent[], type: T) =>
  posted.filter((event): event is Extract<BridgeEvent, { type: T }> => event.type === type);

describe('summarize', () => {
  it('cuenta las estructuras por capa y resume listas largas en números', () => {
    const store = new ViewerStore(initialState('MEDIUM'));
    store.update({
      progress: 0.4567,
      structures: [entry(A, 'BONES'), entry(B, null)],
      layers: [
        { layer: 'BONES', visible: true, opacity: 1, dissected: false },
        { layer: 'UNASSIGNED', visible: false, opacity: 0.5, dissected: false },
        { layer: 'MUSCLES', visible: true, opacity: 1, dissected: true },
      ],
      hidden: [A],
      isolated: [B],
    });
    const state = summarize(store.getSnapshot(), true);
    expect(state.progress).toBe(0.46);
    expect(state.layers.map((layer) => [layer.layer, layer.structures])).toEqual([
      ['BONES', 1],
      ['UNASSIGNED', 1],
      ['MUSCLES', 0],
    ]);
    expect(state).toMatchObject({ hidden: 1, isolated: 1, locked: true, quality: 'MEDIUM' });
    expect(state.asset).toBeNull();
  });
});

describe('BridgeController', () => {
  it('publica el estado solo cuando cambia', () => {
    const { store, posted, controller } = setup();
    controller.publishState();
    controller.publishState();
    expect(ofType(posted, 'state')).toHaveLength(1);
    store.update({ status: 'loading' });
    expect(ofType(posted, 'state')).toHaveLength(2);
    controller.dispose();
    store.update({ status: 'idle' });
    expect(ofType(posted, 'state')).toHaveLength(2);
  });

  it('avisa de los toques y de los errores de carga del núcleo', () => {
    const { events, posted } = setup();
    events.emit('pick', { structureId: A, additive: false, laterality: 'LEFT' });
    events.emit('error', new LoadError('network', 'Sin red'));
    expect(ofType(posted, 'pick')).toEqual([
      { type: 'pick', structureId: A, laterality: 'LEFT', locked: false },
    ]);
    expect(ofType(posted, 'error')).toEqual([
      { type: 'error', code: 'network', message: 'Sin red' },
    ]);
  });

  it('con la selección fijada, tocar el modelo no la cambia', async () => {
    const { viewer, events, posted, controller } = setup();
    await controller.handle({ type: 'lockSelection', ids: [A] });
    expect(viewer.setSelection).toHaveBeenLastCalledWith([A]);
    events.emit('pick', { structureId: B, additive: false, laterality: null });
    expect(ofType(posted, 'pick').at(-1)).toMatchObject({ structureId: B, locked: true });
    expect(viewer.setSelection).toHaveBeenLastCalledWith([A]);
    await controller.handle({ type: 'select', id: B });
    await controller.handle({ type: 'setSelection', ids: [B] });
    expect(viewer.select).not.toHaveBeenCalled();
    expect(viewer.setSelection).toHaveBeenCalledTimes(2);
    expect(ofType(posted, 'state').at(-1)?.state.locked).toBe(true);
    await controller.handle({ type: 'lockSelection', ids: null });
    await controller.handle({ type: 'select', id: B });
    expect(viewer.select).toHaveBeenCalledWith(B);
    await controller.handle({ type: 'lockSelection', ids: [A] });
    await controller.handle({ type: 'resetAll' });
    expect(viewer.resetAll).toHaveBeenCalled();
    expect(ofType(posted, 'state').at(-1)?.state.locked).toBe(false);
  });

  it('carga el manifiesto local y avisa de la duración', async () => {
    const readJson = vi.fn(() => Promise.resolve(MANIFEST));
    const { viewer, posted, controller } = setup(readJson);
    await controller.handle({ type: 'load', manifestUrl: 'models/a/manifest.json' });
    expect(readJson).toHaveBeenCalledWith('models/a/manifest.json');
    expect(viewer.loadManifest).toHaveBeenCalledWith(MANIFEST);
    expect(ofType(posted, 'loaded')).toEqual([
      { type: 'loaded', assetId: A, lod: 'LOW', durationMs: 50 },
    ]);
  });

  it('no avisa de la carga si el núcleo terminó con error', async () => {
    const { viewer, store, posted, controller } = setup(() => Promise.resolve(MANIFEST));
    viewer.loadManifest.mockImplementationOnce(() => {
      store.update({ status: 'error', error: 'parse' });
      return Promise.resolve();
    });
    await controller.handle({ type: 'load', manifestUrl: 'models/a/manifest.json' });
    expect(ofType(posted, 'loaded')).toHaveLength(0);
    expect(ofType(posted, 'state').at(-1)?.state.error).toBe('parse');
  });

  it('informa si el manifiesto no se puede leer o no es válido', async () => {
    const unreadable = setup(() => Promise.reject(new Error('sin archivo')));
    await unreadable.controller.handle({ type: 'load', manifestUrl: 'm.json' });
    expect(ofType(unreadable.posted, 'error')[0]?.code).toBe('manifest');
    const invalid = setup(() => Promise.resolve({ asset: {} }));
    await invalid.controller.handle({ type: 'load', manifestUrl: 'm.json' });
    expect(ofType(invalid.posted, 'error')[0]?.code).toBe('manifest');
    expect(invalid.viewer.loadManifest).not.toHaveBeenCalled();
  });

  it('traduce cada comando a su llamada al núcleo', async () => {
    const { viewer, controller } = setup();
    await controller.handle({ type: 'frame', ids: [A] });
    await controller.handle({ type: 'frameAll' });
    await controller.handle({ type: 'hide', ids: [A] });
    await controller.handle({ type: 'show', ids: [A] });
    await controller.handle({ type: 'showAll' });
    await controller.handle({ type: 'isolate', ids: [A, B], mode: 'ghost' });
    await controller.handle({ type: 'clearIsolation' });
    await controller.handle({ type: 'setLayerVisible', layer: 'MUSCLES', visible: false });
    await controller.handle({ type: 'setLayerOpacity', layer: 'MUSCLES', value: 0.3 });
    await controller.handle({ type: 'setView', view: 'LEFT' });
    expect(viewer.frameStructures).toHaveBeenCalledWith([A]);
    expect(viewer.frameAll).toHaveBeenCalled();
    expect(viewer.hide).toHaveBeenCalledWith([A]);
    expect(viewer.show).toHaveBeenCalledWith([A]);
    expect(viewer.showAll).toHaveBeenCalled();
    expect(viewer.isolate).toHaveBeenCalledWith([A, B], 'ghost');
    expect(viewer.clearIsolation).toHaveBeenCalled();
    expect(viewer.setLayerVisible).toHaveBeenCalledWith('MUSCLES', false);
    expect(viewer.setLayerOpacity).toHaveBeenCalledWith('MUSCLES', 0.3);
    expect(viewer.setView).toHaveBeenCalledWith('LEFT');
  });

  it('sanea las escenas antes de aplicarlas y avisa de lo que falta en el modelo', async () => {
    const { viewer, controller, posted } = setup();
    viewer.applyScene.mockResolvedValueOnce([B]);
    await controller.handle({
      type: 'applyScene',
      scene: { view: 'ANTERIOR', select: [A, 'no-es-uuid'] } as never,
    });
    expect(viewer.applyScene).toHaveBeenCalledWith({ view: 'ANTERIOR', select: [A] });
    expect(ofType(posted, 'scene')).toEqual([{ type: 'scene', missing: [B] }]);
    viewer.applyScene.mockClear();
    await controller.handle({ type: 'applyScene', scene: 'roto' as never });
    expect(viewer.applyScene).not.toHaveBeenCalled();
    expect(ofType(posted, 'scene')).toHaveLength(1);
  });
});
