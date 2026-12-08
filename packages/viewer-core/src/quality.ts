import type { ManifestFile } from './types';

export type QualityName = 'LOW' | 'MEDIUM' | 'HIGH';
export type LevelOfDetail = ManifestFile['lod'];

export interface QualityProfile {
  name: QualityName;
  /** Límite de la densidad de píxeles (la del dispositivo puede ser mayor). */
  maxPixelRatio: number;
  /** Requiere recrear el contexto WebGL: el lienzo se monta de nuevo al cambiarlo. */
  antialias: boolean;
  shadows: boolean;
  /** Niveles de detalle por orden de preferencia. */
  lodPreference: readonly LevelOfDetail[];
  /** Modelos que se conservan en memoria para volver a ellos sin descargarlos. */
  cacheEntries: number;
  /** Resaltado al pasar el puntero (un raycast por fotograma). */
  hover: boolean;
}

/**
 * Perfiles gráficos (sección 18). No fijan objetivos de FPS: se ajustarán con las
 * mediciones en dispositivos reales (docs/performance/MEASUREMENT_PROTOCOL.md).
 */
export const QUALITY_PROFILES: Readonly<Record<QualityName, QualityProfile>> = {
  LOW: {
    name: 'LOW',
    maxPixelRatio: 1,
    antialias: false,
    shadows: false,
    lodPreference: ['LOW', 'MEDIUM', 'HIGH'],
    cacheEntries: 2,
    hover: false,
  },
  MEDIUM: {
    name: 'MEDIUM',
    maxPixelRatio: 1.5,
    antialias: true,
    shadows: false,
    lodPreference: ['MEDIUM', 'LOW', 'HIGH'],
    cacheEntries: 4,
    hover: true,
  },
  HIGH: {
    name: 'HIGH',
    maxPixelRatio: 2,
    antialias: true,
    shadows: true,
    lodPreference: ['HIGH', 'MEDIUM', 'LOW'],
    cacheEntries: 6,
    hover: true,
  },
};

const ORDER: readonly QualityName[] = ['LOW', 'MEDIUM', 'HIGH'];

export function lowerQuality(name: QualityName): QualityName {
  return ORDER[Math.max(0, ORDER.indexOf(name) - 1)] ?? 'LOW';
}

export function higherQuality(name: QualityName): QualityName {
  return ORDER[Math.min(ORDER.length - 1, ORDER.indexOf(name) + 1)] ?? 'HIGH';
}

export interface DeviceHints {
  /** GB aproximados (navigator.deviceMemory); no existe en todos los navegadores. */
  deviceMemory?: number | undefined;
  hardwareConcurrency?: number | undefined;
  /** Puntero táctil principal (móviles y tabletas). */
  coarsePointer?: boolean | undefined;
  /** El usuario pidió ahorro de datos. */
  saveData?: boolean | undefined;
}

/**
 * Perfil inicial a partir de pistas del dispositivo. Es solo un punto de partida:
 * el visor baja o sube el perfil según el rendimiento medido.
 */
export function detectQuality(hints: DeviceHints): QualityName {
  const memory = hints.deviceMemory;
  const cores = hints.hardwareConcurrency;
  if (
    hints.saveData ||
    (memory !== undefined && memory <= 2) ||
    (cores !== undefined && cores <= 2)
  ) {
    return 'LOW';
  }
  if (
    hints.coarsePointer ||
    (memory !== undefined && memory <= 4) ||
    (cores !== undefined && cores <= 4)
  ) {
    return 'MEDIUM';
  }
  return 'HIGH';
}

/** Elige el archivo según el perfil; si falta el nivel preferido, el siguiente disponible. */
export function chooseFile(
  files: readonly ManifestFile[],
  profile: QualityProfile,
): ManifestFile | null {
  const glb = files.filter((file) => file.format === 'GLB' || file.format === 'GLTF');
  for (const lod of profile.lodPreference) {
    const match = glb.find((file) => file.lod === lod && file.url);
    if (match) return match;
  }
  return null;
}

/**
 * Parámetros iniciales de la calidad adaptativa. **No son objetivos de rendimiento**
 * (sección 18): son el umbral a partir del cual el visor reduce la carga gráfica, y se
 * calibrarán con las mediciones del protocolo en dispositivos reales.
 */
export const ADAPTIVE_QUALITY_DEFAULTS = { minFps: 30, windows: 3 } as const;

/**
 * Baja un nivel de calidad tras varias ventanas seguidas de actividad por debajo del
 * umbral. Nunca sube sola: subir es una decisión del usuario (evita oscilaciones).
 */
export class AdaptiveQuality {
  private lowWindows = 0;

  constructor(
    private readonly minFps: number = ADAPTIVE_QUALITY_DEFAULTS.minFps,
    private readonly windows: number = ADAPTIVE_QUALITY_DEFAULTS.windows,
  ) {}

  /** Devuelve true cuando hay que bajar un nivel. */
  observe(fps: number): boolean {
    this.lowWindows = fps < this.minFps ? this.lowWindows + 1 : 0;
    if (this.lowWindows < this.windows) return false;
    this.lowWindows = 0;
    return true;
  }

  reset(): void {
    this.lowWindows = 0;
  }
}
