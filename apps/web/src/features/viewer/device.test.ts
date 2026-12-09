import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  deviceContext,
  deviceHints,
  hasWebGL,
  jsHeapBytes,
  prefersReducedMotion,
  qualityFromSearch,
} from './device';

function stubMatchMedia(matches: (query: string) => boolean) {
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: matches(query) }));
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('dispositivo', () => {
  it('lee la calidad de la URL en español o en inglés', () => {
    expect(qualityFromSearch('?calidad=baja')).toBe('LOW');
    expect(qualityFromSearch('?calidad=MEDIA')).toBe('MEDIUM');
    expect(qualityFromSearch('?calidad=high')).toBe('HIGH');
    expect(qualityFromSearch('?calidad=ultra')).toBeNull();
    expect(qualityFromSearch('')).toBeNull();
  });

  it('reúne las pistas del dispositivo y la preferencia de movimiento reducido', () => {
    stubMatchMedia((query) => query.includes('coarse') || query.includes('reduced-motion'));
    expect(deviceHints()).toMatchObject({ coarsePointer: true });
    expect(prefersReducedMotion()).toBe(true);
    vi.unstubAllGlobals();
    vi.stubGlobal('matchMedia', undefined);
    expect(prefersReducedMotion()).toBe(false);
  });

  it('detecta WebGL sin fallar si el navegador no lo tiene', () => {
    const getContext = vi.spyOn(HTMLCanvasElement.prototype, 'getContext');
    getContext.mockReturnValue(null);
    expect(hasWebGL()).toBe(false);
    getContext.mockReturnValueOnce({} as RenderingContext);
    expect(hasWebGL()).toBe(true);
    getContext.mockImplementation(() => {
      throw new Error('sin contexto');
    });
    expect(hasWebGL()).toBe(false);
  });

  it('describe el dispositivo para el informe de métricas', () => {
    const gl = {
      getExtension: () => ({ UNMASKED_RENDERER_WEBGL: 37446 }),
      getParameter: () => 'GPU de prueba',
    } as unknown as WebGLRenderingContext;
    expect(deviceContext(gl)).toMatchObject({
      webglRenderer: 'GPU de prueba',
      devicePixelRatio: 1,
    });
    const withoutInfo = { getExtension: () => null } as unknown as WebGLRenderingContext;
    expect(deviceContext(withoutInfo).webglRenderer).toBeNull();
    expect(deviceContext().webglRenderer).toBeNull();
  });

  it('informa de la memoria de JavaScript solo si el navegador la expone', () => {
    expect(jsHeapBytes()).toBeUndefined();
    vi.stubGlobal('performance', { ...performance, memory: { usedJSHeapSize: 1024 } });
    expect(jsHeapBytes()).toBe(1024);
  });
});
