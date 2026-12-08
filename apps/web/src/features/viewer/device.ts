import type { DeviceHints, QualityName } from '@anatomy-lab/viewer-core';

interface NavigatorHints {
  deviceMemory?: number;
  connection?: { saveData?: boolean };
}

function media(query: string): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia(query).matches;
}

/** Pistas del dispositivo para el perfil gráfico inicial (solo un punto de partida). */
export function deviceHints(): DeviceHints {
  const nav = navigator as Navigator & NavigatorHints;
  return {
    deviceMemory: nav.deviceMemory,
    hardwareConcurrency: nav.hardwareConcurrency,
    coarsePointer: media('(pointer: coarse)'),
    saveData: nav.connection?.saveData,
  };
}

export function prefersReducedMotion(): boolean {
  return media('(prefers-reduced-motion: reduce)');
}

/** ¿Hay WebGL? Sin él no se monta el lienzo y se explica el motivo. */
export function hasWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2') ?? canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

const QUALITIES: readonly QualityName[] = ['LOW', 'MEDIUM', 'HIGH'];

/** ?calidad=baja|media|alta (o LOW|MEDIUM|HIGH): fija el perfil, p. ej. en las mediciones. */
export function qualityFromSearch(search: string): QualityName | null {
  const value = new URLSearchParams(search).get('calidad')?.toUpperCase();
  const aliases: Record<string, QualityName> = { BAJA: 'LOW', MEDIA: 'MEDIUM', ALTA: 'HIGH' };
  const quality = (value && aliases[value]) ?? value;
  return QUALITIES.find((item) => item === quality) ?? null;
}

/** Datos del dispositivo que acompañan al informe de métricas exportado por el usuario. */
export function deviceContext(gl?: WebGLRenderingContext | WebGL2RenderingContext | null) {
  const nav = navigator as Navigator & NavigatorHints;
  let renderer: string | null = null;
  if (gl) {
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    renderer = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : null;
  }
  return {
    userAgent: nav.userAgent,
    language: nav.language,
    devicePixelRatio: window.devicePixelRatio,
    screen: { width: window.screen.width, height: window.screen.height },
    viewport: { width: window.innerWidth, height: window.innerHeight },
    hardwareConcurrency: nav.hardwareConcurrency,
    deviceMemory: nav.deviceMemory ?? null,
    coarsePointer: media('(pointer: coarse)'),
    webglRenderer: renderer,
  };
}

/** Memoria de JavaScript en uso (solo en navegadores basados en Chromium). */
export function jsHeapBytes(): number | undefined {
  return (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory
    ?.usedJSHeapSize;
}
