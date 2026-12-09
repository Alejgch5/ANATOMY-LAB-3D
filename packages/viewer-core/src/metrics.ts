/**
 * Métricas de la sección 18: FPS, tiempo de carga, memoria, peso de archivos, tiempo de
 * respuesta de la API y errores de renderizado. Se muestran en el visor y se exportan en
 * JSON para el protocolo de medición en dispositivos reales.
 *
 * El visor pinta bajo demanda: en reposo no hay fotogramas. Los FPS se calculan solo sobre
 * tramos continuos (sin pausas de más de ``IDLE_GAP_MS``) para no confundir reposo con
 * lentitud.
 */

export interface LoadRecord {
  url: string;
  bytes: number;
  durationMs: number;
  fromCache: boolean;
  lod: string;
}

export interface RendererStats {
  drawCalls: number;
  triangles: number;
  geometries: number;
  textures: number;
}

export interface FrameSummary {
  durationMs: number;
  frames: number;
  averageFps: number;
  p95FrameMs: number;
  worstFrameMs: number;
}

export interface MetricsSnapshot extends RendererStats {
  fps: number | null;
  frameTimeMs: number | null;
  /** FPS de cada ventana de un segundo con actividad continua (las últimas). */
  fpsSamples: number[];
  loads: LoadRecord[];
  lastLoadMs: number | null;
  bytesLoaded: number;
  apiTimesMs: number[];
  renderErrors: number;
  contextLost: number;
  loadErrors: number;
  jsHeapMb: number | null;
  geometryMb: number | null;
  textureMb: number | null;
}

export const WINDOW_MS = 1000;
/** Una pausa mayor entre fotogramas indica reposo (pintado bajo demanda), no lentitud. */
export const IDLE_GAP_MS = 250;
const MAX_RECORDS = 20;

const round = (value: number, decimals: number) => {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
};
const toMb = (bytes: number) => round(bytes / 1048576, 1);

/** Resumen de una serie de marcas de tiempo de fotogramas (ms). */
export function summarizeFrames(timestamps: readonly number[]): FrameSummary | null {
  if (timestamps.length < 2) return null;
  const deltas: number[] = [];
  for (let index = 1; index < timestamps.length; index += 1) {
    deltas.push((timestamps[index] ?? 0) - (timestamps[index - 1] ?? 0));
  }
  const durationMs = (timestamps[timestamps.length - 1] ?? 0) - (timestamps[0] ?? 0);
  if (durationMs <= 0) return null;
  const sorted = [...deltas].sort((a, b) => a - b);
  const p95 = sorted[Math.max(0, Math.ceil(sorted.length * 0.95) - 1)] ?? 0;
  return {
    durationMs: round(durationMs, 1),
    frames: deltas.length,
    averageFps: round((deltas.length * 1000) / durationMs, 1),
    p95FrameMs: round(p95, 2),
    worstFrameMs: round(sorted[sorted.length - 1] ?? 0, 2),
  };
}

export class MetricsCollector {
  private frames: number[] = [];
  private windowStart: number | null = null;
  private readonly samples: number[] = [];
  private readonly loads: LoadRecord[] = [];
  private readonly apiTimes: number[] = [];
  private renderErrors = 0;
  private contextLost = 0;
  private loadErrors = 0;

  /**
   * Registra un fotograma (``now`` en ms, performance.now()). Devuelve los FPS de la
   * ventana si acaba de completarse un segundo de actividad continua; si no, null.
   */
  recordFrame(now: number): number | null {
    const last = this.frames[this.frames.length - 1];
    if (last === undefined || now - last > IDLE_GAP_MS) {
      this.frames = [];
      this.windowStart = now;
    }
    this.frames.push(now);
    const limit = now - WINDOW_MS;
    while (this.frames.length > 0 && (this.frames[0] ?? 0) < limit) this.frames.shift();
    if (this.windowStart !== null && now - this.windowStart >= WINDOW_MS) {
      this.windowStart = now;
      const fps = this.fps();
      if (fps !== null) {
        this.samples.push(round(fps, 1));
        if (this.samples.length > MAX_RECORDS) this.samples.shift();
      }
      return fps;
    }
    return null;
  }

  fps(): number | null {
    if (this.frames.length < 2) return null;
    const first = this.frames[0] ?? 0;
    const last = this.frames[this.frames.length - 1] ?? 0;
    const span = last - first;
    return span > 0 ? ((this.frames.length - 1) * 1000) / span : null;
  }

  /** FPS actuales, o null si el visor está en reposo. */
  currentFps(now: number): number | null {
    const last = this.frames[this.frames.length - 1];
    if (last === undefined || now - last > IDLE_GAP_MS) return null;
    return this.fps();
  }

  recordLoad(record: LoadRecord): void {
    this.loads.push(record);
    if (this.loads.length > MAX_RECORDS) this.loads.shift();
  }

  recordLoadError(): void {
    this.loadErrors += 1;
  }

  recordApiTime(durationMs: number): void {
    this.apiTimes.push(round(durationMs, 1));
    if (this.apiTimes.length > MAX_RECORDS) this.apiTimes.shift();
  }

  recordRenderError(kind: 'error' | 'context-lost' = 'error'): void {
    if (kind === 'context-lost') this.contextLost += 1;
    else this.renderErrors += 1;
  }

  snapshot(
    stats: RendererStats,
    extra: {
      now?: number;
      jsHeapBytes?: number;
      geometryBytes?: number;
      textureBytes?: number;
    } = {},
  ): MetricsSnapshot {
    const fps = extra.now === undefined ? this.fps() : this.currentFps(extra.now);
    const last = this.loads[this.loads.length - 1];
    return {
      ...stats,
      fps: fps === null ? null : round(fps, 1),
      frameTimeMs: fps === null ? null : round(1000 / fps, 2),
      fpsSamples: [...this.samples],
      loads: [...this.loads],
      lastLoadMs: last ? Math.round(last.durationMs) : null,
      bytesLoaded: this.loads.reduce((total, load) => total + (load.fromCache ? 0 : load.bytes), 0),
      apiTimesMs: [...this.apiTimes],
      renderErrors: this.renderErrors,
      contextLost: this.contextLost,
      loadErrors: this.loadErrors,
      jsHeapMb: extra.jsHeapBytes === undefined ? null : toMb(extra.jsHeapBytes),
      geometryMb: extra.geometryBytes === undefined ? null : toMb(extra.geometryBytes),
      textureMb: extra.textureBytes === undefined ? null : toMb(extra.textureBytes),
    };
  }
}
