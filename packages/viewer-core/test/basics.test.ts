import { BufferGeometry, Group, Line, Mesh, MeshBasicMaterial, Texture } from 'three';
import { describe, expect, it, vi } from 'vitest';

import { Emitter } from '../src/emitter';
import { DEFAULT_DISSECTION_ORDER, isLayer, LAYERS } from '../src/layers';
import { IDLE_GAP_MS, MetricsCollector, summarizeFrames } from '../src/metrics';
import {
  ADAPTIVE_QUALITY_DEFAULTS,
  AdaptiveQuality,
  chooseFile,
  detectQuality,
  higherQuality,
  lowerQuality,
  QUALITY_PROFILES,
} from '../src/quality';
import { initialState, ViewerStore } from '../src/store';
import { isLine, isMesh, isTexture, materialsOf } from '../src/three-utils';
import { file } from './helpers';

describe('capas', () => {
  it('define las 13 capas de la sección 8.3 sin repetir', () => {
    expect(LAYERS).toHaveLength(13);
    expect(new Set(LAYERS).size).toBe(13);
  });

  it('el orden de disección por defecto recorre cada capa una vez, desde la piel', () => {
    expect([...DEFAULT_DISSECTION_ORDER].sort()).toEqual([...LAYERS].sort());
    expect(DEFAULT_DISSECTION_ORDER[0]).toBe('SKIN');
  });

  it('isLayer distingue valores válidos', () => {
    expect(isLayer('BONES')).toBe(true);
    expect(isLayer('UNASSIGNED')).toBe(false);
    expect(isLayer(null)).toBe(false);
  });
});

describe('Emitter', () => {
  it('emite, da de baja y limpia', () => {
    const emitter = new Emitter<{ ping: number }>();
    const handler = vi.fn();
    const off = emitter.on('ping', handler);
    emitter.emit('ping', 1);
    off();
    emitter.emit('ping', 2);
    emitter.on('ping', handler);
    emitter.clear();
    emitter.emit('ping', 3);
    expect(handler.mock.calls).toEqual([[1]]);
  });
});

describe('ViewerStore', () => {
  it('conserva la referencia si nada cambia y avisa solo con cambios', () => {
    const store = new ViewerStore(initialState('MEDIUM'));
    const listener = vi.fn();
    const off = store.subscribe(listener);
    const before = store.getSnapshot();
    store.update({ quality: 'MEDIUM' });
    expect(store.getSnapshot()).toBe(before);
    expect(listener).not.toHaveBeenCalled();
    store.update({ quality: 'LOW' });
    expect(store.getSnapshot()).not.toBe(before);
    expect(store.getSnapshot().quality).toBe('LOW');
    expect(listener).toHaveBeenCalledTimes(1);
    off();
    store.update({ quality: 'HIGH' });
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('el estado inicial no tiene modelo ni selección', () => {
    const state = initialState('HIGH');
    expect(state).toMatchObject({
      status: 'idle',
      selection: [],
      labels: 'selection',
      autoQuality: true,
      quality: 'HIGH',
      benchmarking: false,
    });
    expect(state.planes.SAGITTAL).toEqual({ enabled: false, position: 0, flipped: false });
  });
});

describe('perfiles de calidad', () => {
  it('sube y baja sin salirse de los extremos', () => {
    expect(lowerQuality('HIGH')).toBe('MEDIUM');
    expect(lowerQuality('LOW')).toBe('LOW');
    expect(higherQuality('LOW')).toBe('MEDIUM');
    expect(higherQuality('HIGH')).toBe('HIGH');
  });

  it('propone un perfil inicial con las pistas del dispositivo', () => {
    expect(detectQuality({})).toBe('HIGH');
    expect(detectQuality({ saveData: true })).toBe('LOW');
    expect(detectQuality({ deviceMemory: 2 })).toBe('LOW');
    expect(detectQuality({ hardwareConcurrency: 2 })).toBe('LOW');
    expect(detectQuality({ coarsePointer: true })).toBe('MEDIUM');
    expect(detectQuality({ deviceMemory: 4, hardwareConcurrency: 8 })).toBe('MEDIUM');
    expect(detectQuality({ deviceMemory: 8, hardwareConcurrency: 4 })).toBe('MEDIUM');
    expect(detectQuality({ deviceMemory: 8, hardwareConcurrency: 8 })).toBe('HIGH');
  });

  it('elige el archivo por nivel de detalle preferido y salta lo inutilizable', () => {
    const files = [
      file('HIGH'),
      file('LOW'),
      file('MEDIUM', { url: null }),
      file('LOW', { format: 'KTX2' }),
    ];
    expect(chooseFile(files, QUALITY_PROFILES.HIGH)?.lod).toBe('HIGH');
    expect(chooseFile(files, QUALITY_PROFILES.LOW)?.lod).toBe('LOW');
    // MEDIUM no tiene URL: el perfil medio usa el siguiente preferido (LOW).
    expect(chooseFile(files, QUALITY_PROFILES.MEDIUM)?.lod).toBe('LOW');
    expect(chooseFile([file('HIGH', { format: 'PNG' })], QUALITY_PROFILES.HIGH)).toBeNull();
  });

  it('solo el perfil alto usa sombras; el bajo prescinde de antialiasing y resaltado', () => {
    expect(QUALITY_PROFILES.HIGH.shadows).toBe(true);
    expect(QUALITY_PROFILES.MEDIUM.shadows).toBe(false);
    expect(QUALITY_PROFILES.LOW).toMatchObject({
      antialias: false,
      hover: false,
      maxPixelRatio: 1,
    });
  });
});

describe('AdaptiveQuality', () => {
  it('baja solo tras varias ventanas lentas seguidas', () => {
    const adaptive = new AdaptiveQuality(30, 3);
    expect(adaptive.observe(20)).toBe(false);
    expect(adaptive.observe(20)).toBe(false);
    expect(adaptive.observe(45)).toBe(false); // una ventana buena reinicia la cuenta
    expect(adaptive.observe(20)).toBe(false);
    expect(adaptive.observe(20)).toBe(false);
    expect(adaptive.observe(20)).toBe(true);
    expect(adaptive.observe(20)).toBe(false); // vuelve a contar desde cero
    adaptive.reset();
  });

  it('usa los parámetros iniciales documentados', () => {
    expect(ADAPTIVE_QUALITY_DEFAULTS).toEqual({ minFps: 30, windows: 3 });
    const adaptive = new AdaptiveQuality();
    expect([adaptive.observe(10), adaptive.observe(10), adaptive.observe(10)]).toEqual([
      false,
      false,
      true,
    ]);
  });
});

describe('MetricsCollector', () => {
  it('mide FPS solo en tramos continuos y da una muestra por segundo', () => {
    const metrics = new MetricsCollector();
    const samples: (number | null)[] = [];
    for (let frame = 0; frame <= 60; frame += 1) {
      samples.push(metrics.recordFrame(1000 + frame * (1000 / 60)));
    }
    const completed = samples.filter((value) => value !== null);
    expect(completed).toHaveLength(1);
    expect(completed[0]).toBeCloseTo(60, 0);
    expect(metrics.currentFps(2000)).toBeCloseTo(60, 0);
    // En reposo no hay FPS: el visor pinta bajo demanda.
    expect(metrics.currentFps(2000 + IDLE_GAP_MS + 1)).toBeNull();
    // Tras una pausa empieza un tramo nuevo.
    expect(metrics.recordFrame(5000)).toBeNull();
    expect(metrics.fps()).toBeNull();
    expect(metrics.currentFps(5000)).toBeNull();
    expect(
      metrics.snapshot({ drawCalls: 0, triangles: 0, geometries: 0, textures: 0 }).fpsSamples,
    ).toEqual([60]);
  });

  it('resume fotogramas con media, percentil 95 y peor fotograma', () => {
    const summary = summarizeFrames([0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 150]);
    expect(summary).toEqual({
      durationMs: 150,
      frames: 10,
      averageFps: 66.7,
      p95FrameMs: 60,
      worstFrameMs: 60,
    });
    expect(summarizeFrames([5])).toBeNull();
    expect(summarizeFrames([5, 5])).toBeNull();
  });

  it('registra cargas, API, errores y memoria', () => {
    const metrics = new MetricsCollector();
    for (let index = 0; index < 25; index += 1) {
      metrics.recordLoad({
        url: `m${index}`,
        bytes: 1,
        durationMs: 1,
        fromCache: false,
        lod: 'LOW',
      });
    }
    metrics.recordLoad({ url: 'a', bytes: 1000, durationMs: 120.4, fromCache: false, lod: 'HIGH' });
    metrics.recordLoad({ url: 'a', bytes: 1000, durationMs: 0, fromCache: true, lod: 'HIGH' });
    for (let index = 0; index < 25; index += 1) metrics.recordApiTime(index + 0.04);
    metrics.recordRenderError();
    metrics.recordRenderError('context-lost');
    metrics.recordLoadError();
    const stats = { drawCalls: 3, triangles: 900, geometries: 2, textures: 1 };
    const snapshot = metrics.snapshot(stats, {
      jsHeapBytes: 50 * 1048576,
      geometryBytes: 1048576 * 2.25,
      textureBytes: 0,
    });
    expect(snapshot).toMatchObject({
      ...stats,
      lastLoadMs: 0,
      renderErrors: 1,
      contextLost: 1,
      loadErrors: 1,
      jsHeapMb: 50,
      geometryMb: 2.3,
      textureMb: 0,
      fps: null,
      frameTimeMs: null,
    });
    expect(snapshot.loads).toHaveLength(20);
    expect(snapshot.bytesLoaded).toBe(18 + 1000);
    expect(snapshot.apiTimesMs).toHaveLength(20);
    expect(snapshot.apiTimesMs[0]).toBe(5);
    const empty = new MetricsCollector().snapshot(stats);
    expect(empty).toMatchObject({
      jsHeapMb: null,
      geometryMb: null,
      textureMb: null,
      lastLoadMs: null,
    });
  });
});

describe('guardas de tipo de Three.js', () => {
  it('reconocen mallas, líneas y texturas', () => {
    const mesh = new Mesh(new BufferGeometry(), [new MeshBasicMaterial(), new MeshBasicMaterial()]);
    expect(isMesh(mesh)).toBe(true);
    expect(isMesh(new Group())).toBe(false);
    expect(isMesh(null)).toBe(false);
    expect(isLine(new Line())).toBe(true);
    expect(isLine(mesh)).toBe(false);
    expect(isLine(undefined)).toBe(false);
    expect(isTexture(new Texture())).toBe(true);
    expect(isTexture({})).toBe(false);
    expect(isTexture(null)).toBe(false);
    expect(materialsOf(mesh)).toHaveLength(2);
    expect(materialsOf(new Mesh())).toHaveLength(1);
  });
});
