import { type Object3D, Vector2, Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';

import { AnatomyViewer, type AnatomyViewerOptions } from '../src/AnatomyViewer';
import { UNASSIGNED } from '../src/layers';
import { SELECTED_STYLE } from '../src/managers/HighlightManager';
import {
  FakeControls,
  FakeElement,
  type FetchRoute,
  HIGH_URL,
  IDS,
  LOW_URL,
  makeCamera,
  makeFetch,
  makeManifest,
  makeModel,
  makeParser,
  makeRenderer,
  makeScene,
} from './helpers';

function createViewer(
  options: Partial<AnatomyViewerOptions> = {},
  routes: Record<string, FetchRoute> = { [HIGH_URL]: {}, [LOW_URL]: {} },
) {
  const http = makeFetch(routes);
  const parser = makeParser();
  let clock = 0;
  const viewer = new AnatomyViewer({ parser, fetch: http.fetch, now: () => clock, ...options });
  return {
    viewer,
    manifest: makeManifest(),
    http,
    parser,
    setClock: (value: number) => {
      clock = value;
    },
  };
}

function attach(viewer: AnatomyViewer, withControls = true) {
  const renderer = makeRenderer();
  const scene = makeScene();
  const camera = makeCamera();
  const element = new FakeElement();
  const holder: { controls?: FakeControls } = {};
  viewer.attach({
    renderer,
    scene,
    camera,
    domElement: element as unknown as HTMLElement,
    devicePixelRatio: 2,
    ...(withControls
      ? {
          createControls: (target) => {
            holder.controls = new FakeControls(target);
            return holder.controls;
          },
        }
      : {}),
  });
  const controls = holder.controls ?? new FakeControls(camera);
  return { renderer, scene, camera, element, controls };
}

const layer = (viewer: AnatomyViewer, name: string) =>
  viewer.state.layers.find((item) => item.layer === name);

describe('AnatomyViewer: carga', () => {
  it('carga el manifiesto y publica estructuras, capas y procedencia', async () => {
    const { viewer, manifest, http } = createViewer({ quality: 'HIGH' });
    const loaded = vi.fn();
    const invalidate = vi.fn();
    viewer.events.on('loaded', loaded);
    viewer.events.on('invalidate', invalidate);
    await viewer.loadManifest(manifest);
    const state = viewer.state;
    expect(state.status).toBe('ready');
    expect(state.progress).toBe(1);
    expect(state.asset).toMatchObject({
      title: 'Brazo ficticio',
      lod: 'HIGH',
      fictitious: true,
      license: 'CC0-1.0',
      attribution: 'Modelo geométrico de prueba',
    });
    expect(state.structures.map((entry) => entry.id)).toEqual([IDS.bone, IDS.muscle, IDS.skin]);
    expect(state.layers.map((item) => item.layer)).toEqual([
      'SKIN',
      'MUSCLES',
      'BONES',
      UNASSIGNED,
    ]);
    expect(state.dissectionSteps).toEqual(['SKIN', 'MUSCLES', 'BONES']);
    expect(state.missingNodes).toEqual(['missing_node']);
    expect(state.unmappedNodes).toEqual(['context_mesh']);
    expect(http.calls).toEqual([HIGH_URL]);
    expect(loaded).toHaveBeenCalledWith({ url: HIGH_URL, lod: 'HIGH', fromCache: false });
    expect(invalidate).toHaveBeenCalled();
    const metrics = viewer.metricsSnapshot();
    expect(metrics.loads).toHaveLength(1);
    expect(metrics.geometryMb).not.toBeNull();
    viewer.dispose();
  });

  it('carga progresiva: primero LOW y después el preferido, conservando el estado', async () => {
    const { viewer, manifest, http } = createViewer(
      { quality: 'HIGH' },
      { [LOW_URL]: {}, [HIGH_URL]: { hold: true } },
    );
    const loading = viewer.loadManifest(manifest, { progressive: true });
    await vi.waitFor(() => expect(viewer.state.asset?.lod).toBe('LOW'));
    expect(viewer.state.status).toBe('loading');
    expect(viewer.state.progress).toBeCloseTo(0.5);
    viewer.select(IDS.muscle);
    viewer.hide([IDS.skin]);
    viewer.setPlane('SAGITTAL', { enabled: true });
    viewer.showRelations(IDS.muscle, [{ structureId: IDS.bone, category: 'FUNCTIONAL' }]);
    http.release();
    await loading;
    expect(http.calls).toEqual([LOW_URL, HIGH_URL]);
    expect(viewer.state.asset?.lod).toBe('HIGH');
    expect(viewer.state.status).toBe('ready');
    expect(viewer.state.selection).toEqual([IDS.muscle]);
    expect(viewer.state.hidden).toEqual([IDS.skin]);
    expect(viewer.registry.meshesOf(IDS.skin)[0]?.visible).toBe(false);
    expect(viewer.state.planes.SAGITTAL.enabled).toBe(true);
    expect(viewer.dissection.planes).toHaveLength(1);
    expect(viewer.relationships.group.children).toHaveLength(1);
    expect(viewer.highlight.styleFor(IDS.muscle)).toBe(SELECTED_STYLE);
  });

  it('el mismo archivo sale de la caché; un activo nuevo reinicia la interacción', async () => {
    const { viewer, manifest, http } = createViewer({ quality: 'HIGH' });
    await viewer.loadManifest(manifest);
    viewer.select(IDS.bone);
    viewer.setDissectionLevel(1);
    await viewer.loadManifest(manifest);
    expect(http.calls).toHaveLength(1);
    expect(viewer.metricsSnapshot().loads.at(-1)?.fromCache).toBe(true);
    expect(viewer.state.selection).toEqual([IDS.bone]);
    expect(viewer.state.dissectionLevel).toBe(1);
    const other = makeManifest({
      asset: { ...manifest.asset, id: 'b0000000-0000-4000-8000-000000000002' },
    });
    await viewer.loadManifest(other);
    expect(http.calls).toHaveLength(1);
    expect(viewer.state.selection).toEqual([]);
    expect(viewer.state.dissectionLevel).toBe(0);
    expect(viewer.state.structures).toHaveLength(3);
  });

  it('una carga nueva cancela la anterior', async () => {
    const { viewer, manifest, http } = createViewer(
      { quality: 'HIGH' },
      { [HIGH_URL]: { hold: true }, [LOW_URL]: {} },
    );
    const first = viewer.loadManifest(manifest);
    await vi.waitFor(() => expect(http.calls).toHaveLength(1));
    viewer.setQuality('LOW');
    await viewer.loadManifest(manifest);
    await first;
    expect(viewer.state.asset?.lod).toBe('LOW');
    expect(viewer.state.status).toBe('ready');
  });

  it('se puede cancelar desde fuera, también con una señal ya cancelada', async () => {
    const { viewer, manifest } = createViewer({ quality: 'HIGH' }, { [HIGH_URL]: { hold: true } });
    const controller = new AbortController();
    const loading = viewer.loadManifest(manifest, { signal: controller.signal });
    controller.abort();
    await loading;
    expect(viewer.state.status).toBe('idle');
    const aborted = new AbortController();
    aborted.abort();
    await viewer.loadManifest(manifest, { signal: aborted.signal });
    expect(viewer.state.status).toBe('idle');
  });

  it('un error en el nivel siguiente no retira el nivel ya visible', async () => {
    const { viewer, manifest } = createViewer(
      { quality: 'HIGH' },
      { [LOW_URL]: {}, [HIGH_URL]: { status: 500 } },
    );
    const errors = vi.fn();
    viewer.events.on('error', errors);
    await viewer.loadManifest(manifest, { progressive: true });
    expect(viewer.state).toMatchObject({ status: 'ready', error: 'http' });
    expect(viewer.state.asset?.lod).toBe('LOW');
    expect(errors).toHaveBeenCalledWith(expect.objectContaining({ code: 'http', status: 500 }));
    expect(viewer.metricsSnapshot().loadErrors).toBe(1);
  });

  it('sin modelo visible, el error bloquea; también sin archivos utilizables', async () => {
    const { viewer, manifest } = createViewer({}, {});
    await viewer.loadManifest(manifest);
    expect(viewer.state).toMatchObject({ status: 'error', error: 'http', progress: 0 });
    await viewer.loadManifest(makeManifest({ asset: { ...manifest.asset, files: [] } }));
    expect(viewer.state.error).toBe('missing-url');
  });

  it('un archivo que no produce un objeto 3D es un error de análisis', async () => {
    const parser = makeParser(() => ({}) as never);
    const { viewer, manifest } = createViewer({ parser });
    await viewer.loadManifest(manifest);
    expect(viewer.state).toMatchObject({ status: 'error', error: 'parse' });
    expect(viewer.scene.model).toBeNull();
  });

  it('un fallo inesperado al preparar el modelo no lo deja a medias', async () => {
    const parser = makeParser(() => {
      const broken = makeModel();
      broken.traverse = () => {
        throw new Error('modelo roto');
      };
      return broken;
    });
    const { viewer, manifest } = createViewer({ parser });
    await viewer.loadManifest(manifest);
    expect(viewer.state).toMatchObject({ status: 'error', error: 'parse', structures: [] });
    expect(viewer.scene.model).toBeNull();
  });
});

describe('AnatomyViewer: lienzo e interacción', () => {
  it('se conecta al lienzo y selecciona con clic', async () => {
    const { viewer, manifest } = createViewer({ quality: 'HIGH' });
    await viewer.loadManifest(manifest);
    const { scene, renderer, element, controls } = attach(viewer);
    expect(scene.getObjectByName('anatomy-root')).toBeDefined();
    expect(scene.getObjectByName('anatomy-lights')).toBeDefined();
    expect(scene.getObjectByName('anatomy-relations')).toBeDefined();
    expect(renderer.localClippingEnabled).toBe(true);
    expect(renderer.pixelRatio).toBe(2);
    expect(renderer.shadowMap.enabled).toBe(true);
    expect(viewer.registry.meshesOf(IDS.skin)[0]?.castShadow).toBe(true);
    expect(controls.setLookAt).toHaveBeenCalledWith(
      expect.any(Vector3),
      expect.any(Vector3),
      false,
    );
    expect(controls.limits).not.toBeNull();
    expect(viewer.camera).not.toBeNull();
    const picks = vi.fn();
    viewer.events.on('pick', picks);
    element.click();
    expect(viewer.state.selection).toEqual([IDS.skin]);
    expect(picks).toHaveBeenCalledWith({
      structureId: IDS.skin,
      additive: false,
      laterality: 'NOT_APPLICABLE',
    });
    viewer.hide([IDS.skin]);
    element.click({ ctrlKey: true });
    expect(viewer.state.selection).toEqual([IDS.skin, IDS.bone]);
    element.click({ clientX: 1, clientY: 1, ctrlKey: true }); // vacío y aditivo: no cambia
    expect(viewer.state.selection).toEqual([IDS.skin, IDS.bone]);
    element.click({ clientX: 1, clientY: 1 });
    expect(viewer.state.selection).toEqual([]);
    expect(picks).toHaveBeenLastCalledWith({
      structureId: null,
      additive: false,
      laterality: null,
    });
  });

  it('carga con el lienzo ya conectado y encuadra el modelo', async () => {
    const { viewer, manifest } = createViewer();
    const { controls } = attach(viewer);
    expect(controls.setLookAt).not.toHaveBeenCalled();
    await viewer.loadManifest(manifest);
    expect(controls.setLookAt).toHaveBeenCalledWith(
      expect.any(Vector3),
      expect.any(Vector3),
      false,
    );
  });

  it('resalta al pasar el ratón, como mucho un raycast por fotograma', async () => {
    const { viewer, manifest } = createViewer({ quality: 'HIGH' });
    await viewer.loadManifest(manifest);
    const { element } = attach(viewer);
    element.pointer('pointermove');
    expect(viewer.state.hovered).toBeNull();
    viewer.update(0.016);
    expect(viewer.state.hovered).toBe(IDS.skin);
    element.pointer('pointerleave');
    expect(viewer.state.hovered).toBeNull();
    viewer.setQuality('LOW');
    element.pointer('pointermove');
    viewer.update(0.016);
    expect(viewer.state.hovered).toBeNull();
  });

  it('doble clic encuadra la estructura y los controles piden fotogramas', async () => {
    const { viewer, manifest } = createViewer();
    await viewer.loadManifest(manifest);
    const { element, controls } = attach(viewer);
    element.dispatchEvent(Object.assign(new Event('dblclick'), { clientX: 50, clientY: 50 }));
    expect(controls.fitToBox).toHaveBeenCalled();
    element.dispatchEvent(Object.assign(new Event('dblclick'), { clientX: 1, clientY: 1 }));
    expect(controls.fitToBox).toHaveBeenCalledTimes(1);
    const invalidate = vi.fn();
    viewer.events.on('invalidate', invalidate);
    controls.emitChange();
    expect(invalidate).toHaveBeenCalledTimes(1);
    controls.moving = true;
    expect(viewer.update(0.016)).toBe(true);
    expect(invalidate).toHaveBeenCalledTimes(2);
  });

  it('el clic en una instancia lateral recuerda el lado; la lista no', async () => {
    const { viewer, manifest } = createViewer();
    await viewer.loadManifest(manifest);
    const { camera } = attach(viewer);
    camera.updateMatrixWorld(true);
    viewer.hide([IDS.skin]);
    const at = (x: number) => {
      const point = new Vector3(x, 0, 0).project(camera);
      return new Vector2(point.x, point.y);
    };
    const pick = vi.fn();
    viewer.events.on('pick', pick);

    expect(viewer.pickAt(at(0.5))).toBe(IDS.muscle);
    expect(viewer.state.pickedSide).toEqual({ structureId: IDS.muscle, laterality: 'LEFT' });
    expect(pick).toHaveBeenLastCalledWith({
      structureId: IDS.muscle,
      additive: false,
      laterality: 'LEFT',
    });
    viewer.pickAt(at(-0.5));
    expect(viewer.state.pickedSide).toEqual({ structureId: IDS.muscle, laterality: 'RIGHT' });
    viewer.select(IDS.muscle); // desde la lista: no se sabe el lado
    expect(viewer.state.pickedSide).toBeNull();
    expect(viewer.pickAt(at(0))).toBe(IDS.bone); // impar: sin lado
    expect(viewer.state.pickedSide).toBeNull();
  });

  it('al volver a conectar el lienzo conserva modelo, estado y vista', async () => {
    const { viewer, manifest } = createViewer();
    await viewer.loadManifest(manifest);
    const first = attach(viewer);
    first.controls.position.set(3, 2, 1);
    viewer.select(IDS.bone);
    viewer.detach();
    expect(first.scene.getObjectByName('anatomy-root')).toBeUndefined();
    expect(first.renderer.listenerCount()).toBe(0);
    expect(first.controls.dispose).toHaveBeenCalled();
    first.element.click();
    expect(viewer.state.selection).toEqual([IDS.bone]);
    expect(viewer.labelPositions(100, 100)).toEqual([]);
    expect(viewer.pickAt(first.camera.position.clone().setScalar(0) as never)).toBeNull();
    const second = attach(viewer);
    expect(second.controls.setLookAt).toHaveBeenCalledWith(
      new Vector3(3, 2, 1),
      expect.any(Vector3),
      false,
    );
    viewer.detach();
    viewer.detach();
  });

  it('sin controles de cámara la vista inicial mueve la cámara', async () => {
    const { viewer, manifest } = createViewer();
    await viewer.loadManifest(manifest);
    const { camera } = attach(viewer, false);
    expect(camera.position.z).toBeGreaterThan(0);
    expect(viewer.handleKey('ArrowLeft')).toBe(false);
    expect(viewer.zoom(1)).toBe(false);
  });
});

describe('AnatomyViewer: comandos', () => {
  it('visibilidad, aislamiento, transparencia, disección y cortes', async () => {
    const { viewer, manifest } = createViewer({ quality: 'HIGH' });
    await viewer.loadManifest(manifest);
    const { controls } = attach(viewer);
    viewer.hide([IDS.skin]);
    expect(viewer.state.hidden).toEqual([IDS.skin]);
    viewer.show([IDS.skin]);
    expect(viewer.state.hidden).toEqual([]);
    viewer.isolate([IDS.bone, 'desconocida'], 'ghost');
    expect(viewer.state.isolated).toEqual([IDS.bone]);
    expect(viewer.state.isolationMode).toBe('ghost');
    expect(controls.fitToBox).toHaveBeenCalled();
    expect(viewer.transparency.isGhosted(IDS.skin)).toBe(true);
    viewer.reveal(IDS.skin);
    expect(viewer.state.isolated).toEqual([IDS.bone, IDS.skin]);
    viewer.clearIsolation();
    expect(viewer.state.isolated).toBeNull();
    viewer.isolate(['desconocida']);
    expect(viewer.state.isolated).toBeNull();
    viewer.setLayerVisible('MUSCLES', false);
    expect(layer(viewer, 'MUSCLES')?.visible).toBe(false);
    expect(viewer.hiddenReason(IDS.muscle)).toBe('layer');
    viewer.setDissectionLevel(2);
    expect(viewer.state.dissectionLevel).toBe(2);
    expect(layer(viewer, 'SKIN')?.dissected).toBe(true);
    viewer.hide([IDS.muscle]);
    viewer.setFilter({ system: 'esqueletico' });
    viewer.reveal(IDS.muscle);
    expect(viewer.hiddenReason(IDS.muscle)).toBeNull();
    expect(viewer.state.dissectionLevel).toBe(1);
    expect(layer(viewer, 'MUSCLES')?.visible).toBe(true);
    expect(viewer.state.hidden).toEqual([]);
    viewer.reveal('desconocida');
    viewer.setLayerOpacity('BONES', 0.5);
    expect(layer(viewer, 'BONES')?.opacity).toBe(0.5);
    viewer.setStructureOpacity(IDS.muscle, 0.25);
    expect(viewer.state.structureOpacity).toEqual({ [IDS.muscle]: 0.25 });
    viewer.setStructureOpacity(IDS.muscle, 1);
    expect(viewer.state.structureOpacity).toEqual({});
    viewer.setStructureOpacity('desconocida', 0.5);
    viewer.setPlane('CORONAL', { enabled: true, position: 3 });
    expect(viewer.state.planes.CORONAL).toEqual({ enabled: true, position: 1, flipped: false });
    viewer.setPlane('CORONAL', { flipped: true });
    expect(viewer.state.planes.CORONAL.position).toBe(1);
    viewer.resetPlanes();
    expect(viewer.state.planes.CORONAL.enabled).toBe(false);
    expect(viewer.dissection.planes).toEqual([]);
    viewer.setDissectionLevel(3);
    viewer.showAll();
    expect(viewer.state.dissectionLevel).toBe(0);
    viewer.setLayerVisible('SKIN', false);
    viewer.setPlane('SAGITTAL', { enabled: true });
    viewer.select(IDS.bone);
    viewer.setStructureOpacity(IDS.bone, 0.2);
    viewer.setLayerOpacity(UNASSIGNED, 0.4);
    viewer.showRelations(IDS.bone, [{ structureId: IDS.muscle, category: 'STRUCTURAL' }]);
    viewer.resetAll();
    expect(viewer.state).toMatchObject({
      selection: [],
      structureOpacity: {},
      related: null,
      dissectionLevel: 0,
    });
    expect(viewer.state.layers.every((item) => item.visible && item.opacity === 1)).toBe(true);
    expect(viewer.state.planes.SAGITTAL.enabled).toBe(false);
    expect(viewer.transparency.effectiveOpacity(IDS.bone)).toBe(1);
  });

  it('relaciones y etiquetas', async () => {
    const { viewer, manifest } = createViewer();
    await viewer.loadManifest(manifest);
    attach(viewer);
    expect(viewer.showRelations('desconocida', [])).toBe(0);
    expect(
      viewer.showRelations(IDS.muscle, [
        { structureId: IDS.bone, category: 'TOPOGRAPHIC' },
        { structureId: IDS.nerve, category: 'FUNCTIONAL' },
      ]),
    ).toBe(1);
    expect(viewer.state.related).toEqual({
      sourceId: IDS.muscle,
      items: [{ structureId: IDS.bone, category: 'TOPOGRAPHIC' }],
    });
    viewer.clearRelations();
    expect(viewer.state.related).toBeNull();
    viewer.select(IDS.bone);
    expect(viewer.labelPositions(200, 100)).toHaveLength(1);
    viewer.setLabels('all');
    expect(viewer.state.labels).toBe('all');
    expect(viewer.labelPositions(200, 100)).toHaveLength(4);
    viewer.setLocale('en');
    const bone = viewer.labelPositions(200, 100).find((item) => item.structureId === IDS.bone);
    expect(bone?.text).toBe('Fictitious bone');
  });

  it('cámara y teclado', async () => {
    const { viewer, manifest } = createViewer();
    await viewer.loadManifest(manifest);
    viewer.setFov(100);
    expect(viewer.state.fov).toBe(75);
    const { controls, camera } = attach(viewer);
    expect(camera.fov).toBe(75);
    viewer.setFov(30);
    expect(camera.fov).toBe(30);
    const frames = vi.fn();
    viewer.events.on('frame', frames);
    viewer.update(0.016);
    expect(frames).toHaveBeenCalledTimes(1);
    await viewer.setView('POSTERIOR');
    expect(controls.position.z).toBeLessThan(0);
    await viewer.frameAll();
    expect(controls.fitToBox).toHaveBeenCalled();
    expect(viewer.handleKey('Escape')).toBe(false);
    viewer.select(IDS.bone);
    expect(viewer.handleKey('f')).toBe(true);
    expect(viewer.handleKey('F')).toBe(true);
    expect(viewer.handleKey('Escape')).toBe(true);
    expect(viewer.state.selection).toEqual([]);
    expect(viewer.handleKey('ArrowLeft')).toBe(true);
    expect(controls.rotate).toHaveBeenCalled();
    expect(viewer.handleKey('q')).toBe(false);
    expect(viewer.zoom(1)).toBe(true);
    expect(controls.dolly.mock.lastCall?.[0]).toBeGreaterThan(0);
    expect(viewer.zoom(-1)).toBe(true);
    expect(controls.dolly.mock.lastCall?.[0]).toBeLessThan(0);
    viewer.setReducedMotion(true);
    await viewer.setView('ANTERIOR');
    expect(controls.setLookAt).toHaveBeenLastCalledWith(
      expect.any(Vector3),
      expect.any(Vector3),
      false,
    );
    viewer.setSelection([IDS.muscle, 'desconocida']);
    expect(viewer.state.selection).toEqual([IDS.muscle]);
    viewer.select('desconocida');
    expect(viewer.state.selection).toEqual([IDS.muscle]);
    viewer.clearSelection();
    viewer.cancelPointer();
    await viewer.focusSelection();
    viewer.setHovered(null);
  });

  it('calidad: perfil, nivel de detalle pendiente y recarga', async () => {
    const { viewer, manifest, http } = createViewer({ quality: 'HIGH' });
    await viewer.loadManifest(manifest);
    const { renderer } = attach(viewer);
    const changes = vi.fn();
    viewer.events.on('qualitychange', changes);
    viewer.setQuality('LOW');
    expect(changes).toHaveBeenCalledWith({ from: 'HIGH', to: 'LOW', automatic: false });
    expect(viewer.state.lodPending).toBe(true);
    expect(renderer.pixelRatio).toBe(1);
    expect(renderer.shadowMap.enabled).toBe(false);
    expect(viewer.registry.meshesOf(IDS.skin)[0]?.castShadow).toBe(false);
    viewer.setQuality('LOW');
    expect(changes).toHaveBeenCalledTimes(1);
    await viewer.reloadForQuality();
    expect(viewer.state.asset?.lod).toBe('LOW');
    expect(viewer.state.lodPending).toBe(false);
    expect(http.calls).toHaveLength(2);
    await viewer.reloadForQuality();
    expect(http.calls).toHaveLength(2);
  });

  it('baja el perfil si el rendimiento medido es bajo, salvo que se desactive', async () => {
    const { viewer, manifest, setClock } = createViewer({ quality: 'HIGH' });
    await viewer.loadManifest(manifest);
    attach(viewer);
    const changes = vi.fn();
    viewer.events.on('qualitychange', changes);
    // 20 FPS sostenidos (50 ms por fotograma) durante tres ventanas de un segundo.
    for (let now = 0; now <= 3100; now += 50) {
      setClock(now);
      viewer.update(0.05);
    }
    expect(changes).toHaveBeenCalledWith({ from: 'HIGH', to: 'MEDIUM', automatic: true });
    viewer.setAutoQuality(false);
    expect(viewer.state.autoQuality).toBe(false);
    for (let now = 4000; now <= 8000; now += 50) {
      setClock(now);
      viewer.update(0.05);
    }
    expect(viewer.quality).toBe('MEDIUM');
    viewer.setAutoQuality(true);
    viewer.setQuality('LOW');
    for (let now = 9000; now <= 13000; now += 50) {
      setClock(now);
      viewer.update(0.05);
    }
    expect(viewer.quality).toBe('LOW');
  });

  it('medición de rendimiento reproducible', async () => {
    const { viewer, manifest, setClock } = createViewer({ quality: 'HIGH' });
    expect(await viewer.runBenchmark()).toBeNull(); // sin modelo ni lienzo
    await viewer.loadManifest(manifest);
    const { controls, element } = attach(viewer);
    const invalidations = vi.fn();
    viewer.events.on('invalidate', invalidations);
    const pending = viewer.runBenchmark(1000);
    expect(viewer.state.benchmarking).toBe(true);
    expect(controls.enabled).toBe(false);
    expect(await viewer.runBenchmark(1000)).toBeNull();
    element.click(); // durante la medición no se selecciona
    for (let now = 0; now <= 1000; now += 20) {
      setClock(now);
      viewer.update(0.02);
    }
    const result = await pending;
    expect(result).toMatchObject({
      frames: 50,
      averageFps: 50,
      quality: 'HIGH',
      lod: 'HIGH',
      drawCalls: 12,
      triangles: 3400,
    });
    expect(controls.rotate).toHaveBeenCalled();
    expect(controls.enabled).toBe(true);
    expect(viewer.state.benchmarking).toBe(false);
    expect(viewer.state.selection).toEqual([]);
    expect(invalidations.mock.calls.length).toBeGreaterThan(40);
    expect(viewer.metricsReport({ device: 'prueba' }).benchmarks).toHaveLength(1);
    const cancelled = viewer.runBenchmark(5000);
    viewer.cancelBenchmark();
    expect(await cancelled).toBeNull();
    for (let index = 0; index < 6; index += 1) {
      const run = viewer.runBenchmark(1000);
      setClock(20_000 + index * 2000);
      viewer.update(0.02);
      setClock(21_000 + index * 2000);
      viewer.update(0.02);
      await run;
    }
    expect(viewer.metricsReport().benchmarks).toHaveLength(5);
  });

  it('informe de métricas para el protocolo de medición', async () => {
    const { viewer, manifest } = createViewer({ quality: 'MEDIUM' });
    expect(viewer.metricsReport().asset).toBeNull();
    await viewer.loadManifest(manifest);
    viewer.recordApiTime(42.31);
    const report = viewer.metricsReport({ userAgent: 'prueba' }, 10 * 1048576);
    expect(report).toMatchObject({
      quality: 'MEDIUM',
      autoQuality: true,
      asset: { title: 'Brazo ficticio', fictitious: true, lod: 'LOW' },
      context: { userAgent: 'prueba' },
    });
    expect(report.metrics.jsHeapMb).toBe(10);
    expect(report.metrics.apiTimesMs).toEqual([42.3]);
    expect(Number.isNaN(Date.parse(report.generatedAt))).toBe(false);
  });

  it('dispose libera la caché, el analizador y el estado', async () => {
    const { viewer, manifest, parser } = createViewer();
    await viewer.loadManifest(manifest);
    attach(viewer);
    viewer.dispose();
    expect(parser.dispose).toHaveBeenCalled();
    expect(viewer.cache.size).toBe(0);
    expect(viewer.state.structures).toEqual([]);
  });

  it('usa reloj y perfil por defecto', () => {
    const viewer = new AnatomyViewer({ parser: makeParser() });
    expect(viewer.quality).toBe('MEDIUM');
    expect(viewer.update(0.016)).toBe(false);
    expect(viewer.camera).toBeNull();
    const model: Object3D | null = viewer.scene.model;
    expect(model).toBeNull();
  });
});
