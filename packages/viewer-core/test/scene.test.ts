import { ACESFilmicToneMapping, Box3, type Color, Scene, SRGBColorSpace, Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';

import { CameraManager, computeView, VIEW_DIRECTIONS } from '../src/managers/CameraManager';
import { LightingManager } from '../src/managers/LightingManager';
import { RendererManager, VIEWER_BACKGROUND } from '../src/managers/RendererManager';
import { SceneManager } from '../src/managers/SceneManager';
import { MetricsCollector } from '../src/metrics';
import { QUALITY_PROFILES } from '../src/quality';
import { FakeControls, makeCamera, makeModel, makeRenderer } from './helpers';

const unitBox = () => new Box3(new Vector3(-1, -1, -1), new Vector3(1, 1, 1));

describe('SceneManager', () => {
  it('sustituye el modelo bajo una raíz propia', () => {
    const scene = new Scene();
    const manager = new SceneManager();
    manager.attach(scene);
    expect(scene.getObjectByName('anatomy-root')).toBe(manager.root);
    expect(manager.modelBox().isEmpty()).toBe(true);
    const first = makeModel();
    const second = makeModel();
    manager.setModel(first);
    manager.setModel(second);
    expect(manager.model).toBe(second);
    expect(first.parent).toBeNull();
    expect(manager.modelBox().getSize(new Vector3()).x).toBeCloseTo(2);
    manager.clear();
    expect(manager.model).toBeNull();
    expect(second.parent).toBeNull();
    manager.clear();
    manager.detach();
    expect(manager.root.parent).toBeNull();
  });
});

describe('LightingManager', () => {
  it('activa sombras según el perfil y se ajusta al modelo', () => {
    const scene = new Scene();
    const lighting = new LightingManager();
    lighting.attach(scene);
    expect(scene.getObjectByName('anatomy-lights')).toBe(lighting.group);
    lighting.applyQuality(QUALITY_PROFILES.HIGH);
    expect(lighting.key.castShadow).toBe(true);
    lighting.applyQuality(QUALITY_PROFILES.LOW);
    expect(lighting.key.castShadow).toBe(false);
    lighting.fitTo(new Box3(new Vector3(9, 9, 9), new Vector3(11, 11, 11)));
    const radius = Math.sqrt(3);
    expect(lighting.key.target.position.toArray()).toEqual([10, 10, 10]);
    expect(lighting.key.position.distanceTo(new Vector3(10, 10, 10))).toBeCloseTo(radius * 3);
    expect(lighting.key.shadow.camera.far).toBeCloseTo(radius * 6);
    expect(lighting.key.shadow.normalBias).toBeCloseTo(radius * 0.01);
    lighting.fitTo(new Box3()); // caja vacía: sin cambios
    expect(lighting.key.target.position.toArray()).toEqual([10, 10, 10]);
    lighting.dispose();
    expect(lighting.group.parent).toBeNull();
  });
});

describe('RendererManager', () => {
  it('configura el renderer y cuenta pérdidas de contexto y errores de shader', () => {
    const metrics = new MetricsCollector();
    const manager = new RendererManager(metrics);
    const renderer = makeRenderer();
    const scene = new Scene();
    manager.attach(renderer, scene);
    expect(renderer.localClippingEnabled).toBe(true);
    expect(renderer.toneMapping).toBe(ACESFilmicToneMapping);
    expect(renderer.outputColorSpace).toBe(SRGBColorSpace);
    expect(renderer.info.autoReset).toBe(false);
    expect((scene.background as Color).getHexString()).toBe(VIEWER_BACKGROUND.slice(1));
    expect(renderer.dispatch('webglcontextlost').defaultPrevented).toBe(true);
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    renderer.debug?.onShaderError?.(
      { getProgramInfoLog: () => 'registro' } as unknown as WebGLRenderingContext,
      {} as never,
    );
    expect(error).toHaveBeenCalledWith(expect.any(String), 'registro');
    expect(metrics.snapshot(manager.stats())).toMatchObject({
      contextLost: 1,
      renderErrors: 1,
      drawCalls: 12,
      triangles: 3400,
      geometries: 6,
      textures: 0,
    });
    manager.beginFrame();
    expect(renderer.resetInfo).toHaveBeenCalled();
    manager.applyQuality(QUALITY_PROFILES.MEDIUM, 3);
    expect(renderer.pixelRatio).toBe(1.5);
    expect(renderer.shadowMap.enabled).toBe(false);
    manager.applyQuality(QUALITY_PROFILES.HIGH, 0);
    expect(renderer.pixelRatio).toBe(1);
    expect(renderer.shadowMap.enabled).toBe(true);
    manager.detach();
    expect(renderer.info.autoReset).toBe(true);
    expect(renderer.debug?.onShaderError).toBeNull();
    expect(renderer.listenerCount()).toBe(0);
    expect(manager.stats()).toEqual({ drawCalls: 0, triangles: 0, geometries: 0, textures: 0 });
    manager.applyQuality(QUALITY_PROFILES.LOW, 2); // sin renderer: no hace nada
    manager.beginFrame();
    manager.detach();
  });

  it('funciona con renderers sin depuración de shaders', () => {
    const manager = new RendererManager(new MetricsCollector());
    const renderer = makeRenderer();
    delete renderer.debug;
    manager.attach(renderer, new Scene());
    manager.detach();
    expect(renderer.listenerCount()).toBe(0);
  });
});

describe('computeView', () => {
  it('sitúa la cámara en la dirección anatómica y a distancia para ver la caja', () => {
    const anterior = computeView('ANTERIOR', unitBox(), 45, 1);
    expect(anterior.target.toArray()).toEqual([0, 0, 0]);
    expect(anterior.position.x).toBeCloseTo(0);
    expect(anterior.position.z).toBeGreaterThan(0);
    const radius = Math.sqrt(3);
    expect(anterior.distance).toBeCloseTo((radius / Math.sin((45 * Math.PI) / 360)) * 1.15);
    expect(computeView('LEFT', unitBox(), 45, 1).position.x).toBeGreaterThan(0); // X+ = izquierda
    expect(computeView('RIGHT', unitBox(), 45, 1).position.x).toBeLessThan(0);
    expect(computeView('POSTERIOR', unitBox(), 45, 1).position.z).toBeLessThan(0);
    expect(computeView('SUPERIOR', unitBox(), 45, 1).position.y).toBeGreaterThan(0);
    expect(computeView('INFERIOR', unitBox(), 45, 1).position.y).toBeLessThan(0);
    // En pantallas estrechas limita el campo horizontal: hay que alejarse más.
    expect(computeView('ANTERIOR', unitBox(), 45, 0.5).distance).toBeGreaterThan(anterior.distance);
  });

  it('las seis direcciones son unitarias', () => {
    for (const direction of Object.values(VIEW_DIRECTIONS)) {
      expect(direction.length()).toBeCloseTo(1);
    }
  });
});

describe('CameraManager', () => {
  it('sin controles mueve la cámara directamente', async () => {
    const camera = makeCamera();
    const manager = new CameraManager(camera);
    await manager.setView('LEFT', unitBox());
    expect(camera.position.x).toBeGreaterThan(0);
    expect(manager.hasControls).toBe(false);
    expect(manager.handleKey('ArrowLeft')).toBe(false);
    expect(manager.zoom(1)).toBe(false);
    expect(manager.update(0.016)).toBe(false);
    expect(manager.saveView()).toBeNull();
    manager.onChange(() => undefined)();
    await manager.setView('ANTERIOR', new Box3());
    await manager.frame(new Box3());
    await manager.frame(unitBox());
    manager.orbit(1);
    manager.setEnabled(false);
    await manager.restoreView({ position: new Vector3(), target: new Vector3() });
    expect(camera.position.x).toBeGreaterThan(0);
  });

  it('delega en los controles con transición salvo movimiento reducido', async () => {
    const camera = makeCamera();
    const controls = new FakeControls(camera);
    const manager = new CameraManager(camera);
    manager.setControls(controls);
    await manager.setView('ANTERIOR', unitBox());
    expect(controls.setLookAt).toHaveBeenLastCalledWith(
      expect.any(Vector3),
      expect.any(Vector3),
      true,
    );
    manager.setReducedMotion(true);
    await manager.setView('ANTERIOR', unitBox());
    expect(controls.setLookAt).toHaveBeenLastCalledWith(
      expect.any(Vector3),
      expect.any(Vector3),
      false,
    );
    await manager.frame(unitBox());
    expect(controls.fitToBox).toHaveBeenCalledWith(unitBox(), false);
    manager.setReducedMotion(false);
    await manager.setView('ANTERIOR', unitBox(), false);
    expect(controls.setLookAt).toHaveBeenLastCalledWith(
      expect.any(Vector3),
      expect.any(Vector3),
      false,
    );
  });

  it('teclado: las flechas giran y + / - acercan o alejan', () => {
    const camera = makeCamera();
    const controls = new FakeControls(camera);
    const manager = new CameraManager(camera);
    manager.setControls(controls);
    const step = Math.PI / 18;
    expect(manager.handleKey('ArrowLeft')).toBe(true);
    expect(controls.rotate).toHaveBeenLastCalledWith(-step, 0, true);
    manager.handleKey('ArrowRight');
    expect(controls.rotate).toHaveBeenLastCalledWith(step, 0, true);
    manager.handleKey('ArrowUp');
    expect(controls.rotate).toHaveBeenLastCalledWith(0, -step, true);
    manager.handleKey('ArrowDown');
    expect(controls.rotate).toHaveBeenLastCalledWith(0, step, true);
    manager.handleKey('+');
    manager.handleKey('=');
    manager.handleKey('-');
    expect(controls.dolly).toHaveBeenCalledTimes(3);
    expect(controls.dolly.mock.calls[0]?.[0]).toBeGreaterThan(0);
    expect(controls.dolly.mock.calls[2]?.[0]).toBeLessThan(0);
    expect(manager.zoom(-1)).toBe(true);
    expect(controls.dolly.mock.calls[3]?.[0]).toBe(controls.dolly.mock.calls[2]?.[0]);
    expect(manager.handleKey('x')).toBe(false);
  });

  it('se adapta al tamaño del modelo, conserva la vista y avisa de los cambios', async () => {
    const camera = makeCamera();
    const controls = new FakeControls(camera);
    const manager = new CameraManager(camera);
    manager.setControls(controls);
    manager.adaptTo(unitBox());
    const radius = Math.sqrt(3);
    expect(camera.near).toBeCloseTo(radius * 0.01);
    expect(camera.far).toBeCloseTo(radius * 100);
    expect(controls.limits?.[0]).toBeCloseTo(radius * 0.05);
    expect(controls.limits?.[1]).toBeCloseTo(radius * 10);
    manager.adaptTo(new Box3());
    expect(camera.far).toBeCloseTo(radius * 100);
    controls.position.set(1, 2, 3);
    expect(manager.saveView()?.position.toArray()).toEqual([1, 2, 3]);
    await manager.restoreView({ position: new Vector3(4, 5, 6), target: new Vector3() });
    expect(controls.setLookAt).toHaveBeenLastCalledWith(new Vector3(4, 5, 6), new Vector3(), false);
    manager.orbit(0.5);
    expect(controls.rotate).toHaveBeenLastCalledWith(0.5, 0, false);
    manager.setEnabled(false);
    expect(controls.enabled).toBe(false);
    const listener = vi.fn();
    const off = manager.onChange(listener);
    controls.emitChange();
    off();
    controls.emitChange();
    expect(listener).toHaveBeenCalledTimes(1);
    controls.moving = true;
    expect(manager.update(0.016)).toBe(true);
    manager.setFov(120);
    expect(camera.fov).toBe(75);
    manager.setFov(5);
    expect(camera.fov).toBe(20);
    manager.dispose();
    expect(controls.dispose).toHaveBeenCalled();
    expect(manager.hasControls).toBe(false);
  });
});
