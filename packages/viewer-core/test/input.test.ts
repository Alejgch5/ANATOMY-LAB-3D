import type { Vector2 } from 'three';
import { describe, expect, it, vi } from 'vitest';

import { BenchmarkRunner, MIN_BENCHMARK_MS } from '../src/managers/BenchmarkRunner';
import {
  CLICK_TOLERANCE_PX,
  PointerInput,
  TOUCH_CLICK_TOLERANCE_PX,
} from '../src/managers/PointerInput';
import { FakeElement } from './helpers';

function setup(width = 100) {
  const element = new FakeElement();
  element.width = width;
  let blocked = false;
  const handlers = {
    click: vi.fn<(ndc: Vector2, additive: boolean) => void>(),
    hover: vi.fn<(ndc: Vector2 | null) => void>(),
    doubleClick: vi.fn<(ndc: Vector2) => void>(),
    blocked: () => blocked,
  };
  const input = new PointerInput(element as unknown as HTMLElement, handlers);
  return { element, handlers, input, block: (value: boolean) => (blocked = value) };
}

const dblclick = (element: FakeElement, clientX = 50, clientY = 50) =>
  element.dispatchEvent(Object.assign(new Event('dblclick'), { clientX, clientY }));

describe('PointerInput', () => {
  it('un clic sin arrastre selecciona; con Ctrl, Cmd o Mayús es aditivo', () => {
    const { element, handlers } = setup();
    element.click();
    const [center, additive] = handlers.click.mock.lastCall ?? [];
    expect(center?.x).toBeCloseTo(0);
    expect(center?.y).toBeCloseTo(0);
    expect(additive).toBe(false);
    element.click({ clientX: 100, clientY: 0, ctrlKey: true });
    const [corner, cornerAdditive] = handlers.click.mock.lastCall ?? [];
    expect(corner?.x).toBeCloseTo(1);
    expect(corner?.y).toBeCloseTo(1);
    expect(cornerAdditive).toBe(true);
    element.click({ shiftKey: true });
    expect(handlers.click.mock.lastCall?.[1]).toBe(true);
    element.click({ metaKey: true });
    expect(handlers.click.mock.lastCall?.[1]).toBe(true);
  });

  it('arrastrar más de la tolerancia o usar varios dedos no es un clic', () => {
    const { element, handlers } = setup();
    element.pointer('pointerdown');
    element.pointer('pointermove', { clientX: 50 + CLICK_TOLERANCE_PX + 1 });
    element.pointer('pointerup', { clientX: 56 });
    expect(handlers.click).not.toHaveBeenCalled();
    element.pointer('pointerdown');
    element.pointer('pointermove', { clientX: 52 }); // temblor: sigue siendo clic
    element.pointer('pointerup', { clientX: 52 });
    expect(handlers.click).toHaveBeenCalledTimes(1);
    element.pointer('pointerdown', { pointerId: 1, pointerType: 'touch' });
    element.pointer('pointerdown', { pointerId: 2, pointerType: 'touch' });
    element.pointer('pointerup', { pointerId: 2, pointerType: 'touch' });
    element.pointer('pointerup', { pointerId: 1, pointerType: 'touch' });
    expect(handlers.click).toHaveBeenCalledTimes(1);
    element.click({ button: 2 }); // botón secundario: desplaza, no selecciona
    expect(handlers.click).toHaveBeenCalledTimes(1);
    element.pointer('pointerup', { pointerId: 9 }); // soltar sin pulsar
    expect(handlers.click).toHaveBeenCalledTimes(1);
  });

  it('con el dedo la tolerancia es mayor: un temblor de unos píxeles sigue siendo un toque', () => {
    const { element, handlers } = setup();
    const touch = { pointerId: 4, pointerType: 'touch' };
    element.pointer('pointerdown', touch);
    element.pointer('pointermove', { ...touch, clientX: 50 + CLICK_TOLERANCE_PX + 2 });
    element.pointer('pointerup', { ...touch, clientX: 50 + CLICK_TOLERANCE_PX + 2 });
    expect(handlers.click).toHaveBeenCalledTimes(1);
    element.pointer('pointerdown', touch);
    element.pointer('pointermove', { ...touch, clientX: 50 + TOUCH_CLICK_TOLERANCE_PX + 1 });
    element.pointer('pointerup', { ...touch, clientX: 50 + TOUCH_CLICK_TOLERANCE_PX + 1 });
    expect(handlers.click).toHaveBeenCalledTimes(1); // arrastre: gira la cámara
  });

  it('el paso del ratón pide resaltado y al salir se limpia', () => {
    const { element, handlers, block } = setup();
    element.pointer('pointermove', { clientX: 25, clientY: 75 });
    const [ndc] = handlers.hover.mock.lastCall ?? [];
    expect(ndc?.x).toBeCloseTo(-0.5);
    expect(ndc?.y).toBeCloseTo(-0.5);
    element.pointer('pointermove', { pointerType: 'touch' });
    element.pointer('pointerdown');
    element.pointer('pointermove', { pointerId: 3 }); // con un botón pulsado no se resalta
    element.pointer('pointerup');
    expect(handlers.hover).toHaveBeenCalledTimes(1);
    element.pointer('pointerleave');
    expect(handlers.hover).toHaveBeenLastCalledWith(null);
    element.pointer('pointerleave', { pointerType: 'touch' });
    expect(handlers.hover).toHaveBeenCalledTimes(2);
    handlers.click.mockClear();
    block(true);
    element.pointer('pointermove');
    element.click();
    dblclick(element);
    expect(handlers.hover).toHaveBeenCalledTimes(2);
    expect(handlers.click).not.toHaveBeenCalled();
    expect(handlers.doubleClick).not.toHaveBeenCalled();
    block(false);
    dblclick(element);
    expect(handlers.doubleClick).toHaveBeenCalledTimes(1);
  });

  it('cancel descarta el clic en curso y dispose quita las escuchas', () => {
    const { element, handlers, input } = setup();
    element.pointer('pointerdown');
    input.cancel();
    element.pointer('pointerup');
    element.pointer('pointerdown');
    element.pointer('pointercancel');
    element.pointer('pointerup');
    expect(handlers.click).not.toHaveBeenCalled();
    input.dispose();
    element.click();
    element.pointer('pointermove');
    expect(handlers.click).not.toHaveBeenCalled();
    expect(handlers.hover).toHaveBeenCalledTimes(1); // solo el pointercancel del ratón
  });

  it('un lienzo sin tamaño no produce coordenadas', () => {
    const { element, handlers, input } = setup(0);
    expect(input.toNdc({ clientX: 1, clientY: 1 })).toBeNull();
    element.click();
    element.pointer('pointermove');
    dblclick(element, 1, 1);
    expect(handlers.click).not.toHaveBeenCalled();
    expect(handlers.hover).not.toHaveBeenCalled();
    expect(handlers.doubleClick).not.toHaveBeenCalled();
  });
});

describe('BenchmarkRunner', () => {
  it('gira 360° durante la medición y resume los fotogramas', async () => {
    const runner = new BenchmarkRunner();
    const pending = runner.start(1000);
    expect(runner.running).toBe(true);
    expect(await runner.start(1000)).toBeNull(); // ya hay una en curso
    expect(runner.step(0)).toBe(0);
    let total = 0;
    for (let now = 20; now < 1000; now += 20) total += runner.step(now) ?? 0;
    expect(runner.step(1000)).toBeNull();
    expect(runner.running).toBe(false);
    expect(total).toBeCloseTo((2 * Math.PI * 980) / 1000);
    expect(await pending).toMatchObject({ frames: 50, durationMs: 1000, averageFps: 50 });
    expect(runner.step(1020)).toBeNull();
  });

  it('cancelar resuelve con null; la duración mínima es de un segundo', async () => {
    const runner = new BenchmarkRunner();
    const pending = runner.start(10);
    runner.step(0);
    expect(runner.step(500)).not.toBeNull();
    runner.cancel();
    expect(await pending).toBeNull();
    runner.cancel();
    expect(MIN_BENCHMARK_MS).toBe(1000);
  });
});
