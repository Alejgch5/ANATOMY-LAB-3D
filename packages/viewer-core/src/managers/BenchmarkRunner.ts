import { type FrameSummary, summarizeFrames } from '../metrics';

interface Run {
  durationMs: number;
  timestamps: number[];
  resolve: (summary: FrameSummary | null) => void;
}

/** Duración mínima de una medición. */
export const MIN_BENCHMARK_MS = 1000;

/**
 * Medición reproducible (sección 18): durante ``durationMs`` el visor pinta sin pausa y gira
 * la cámara 360°; al terminar se resumen los tiempos de fotograma.
 */
export class BenchmarkRunner {
  private run: Run | null = null;

  get running(): boolean {
    return this.run !== null;
  }

  /** Resuelve con el resumen, o null si se cancela o no hubo fotogramas suficientes. */
  start(durationMs: number): Promise<FrameSummary | null> {
    if (this.run) return Promise.resolve(null);
    return new Promise((resolve) => {
      this.run = { durationMs: Math.max(MIN_BENCHMARK_MS, durationMs), timestamps: [], resolve };
    });
  }

  /** Registra un fotograma. Devuelve el giro (radianes) de este fotograma, o null si terminó. */
  step(now: number): number | null {
    const run = this.run;
    if (!run) return null;
    const previous = run.timestamps[run.timestamps.length - 1];
    run.timestamps.push(now);
    if (now - (run.timestamps[0] ?? now) >= run.durationMs) {
      this.run = null;
      run.resolve(summarizeFrames(run.timestamps));
      return null;
    }
    return previous === undefined ? 0 : (2 * Math.PI * (now - previous)) / run.durationMs;
  }

  cancel(): void {
    const run = this.run;
    if (!run) return;
    this.run = null;
    run.resolve(null);
  }
}
