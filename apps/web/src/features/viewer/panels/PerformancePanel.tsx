import type {
  AnatomyViewer,
  BenchmarkResult,
  MetricsSnapshot,
  QualityName,
  ViewerState,
} from '@anatomy-lab/viewer-core';
import { useEffect, useState } from 'react';

import { type MessageKey, useLocale, useT } from '../../../i18n';
import { jsHeapBytes } from '../device';
import { formatBytes } from '../text';
import { CheckboxField, PanelSection, SmallButton } from './controls';

const QUALITIES: readonly QualityName[] = ['LOW', 'MEDIUM', 'HIGH'];
const BENCHMARK_MS = 10_000;

interface PerformancePanelProps {
  viewer: AnatomyViewer;
  state: ViewerState;
  onQuality: (quality: QualityName) => void;
  onAutoQuality: (value: boolean) => void;
  onExport: () => void;
}

function useMetrics(viewer: AnatomyViewer): MetricsSnapshot {
  const [metrics, setMetrics] = useState(() => viewer.metricsSnapshot(jsHeapBytes()));
  useEffect(() => {
    const timer = window.setInterval(() => setMetrics(viewer.metricsSnapshot(jsHeapBytes())), 1000);
    return () => window.clearInterval(timer);
  }, [viewer]);
  return metrics;
}

/**
 * Calidad gráfica adaptable y métricas de la sección 18. Sin objetivos de FPS: los valores
 * se registran y se exportan para el protocolo de medición en dispositivos reales.
 */
export function PerformancePanel({
  viewer,
  state,
  onQuality,
  onAutoQuality,
  onExport,
}: PerformancePanelProps) {
  const t = useT();
  const locale = useLocale();
  const metrics = useMetrics(viewer);
  const [benchmark, setBenchmark] = useState<BenchmarkResult | null>(null);
  const number = (value: number | null | undefined, unit = '') =>
    value === null || value === undefined
      ? t('viewer.performance.unavailable')
      : `${new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(value)}${unit}`;

  async function measure() {
    setBenchmark(await viewer.runBenchmark(BENCHMARK_MS));
  }

  const rows: [string, string][] = [
    [
      t('viewer.performance.fps'),
      metrics.fps === null ? t('viewer.performance.idle') : number(metrics.fps),
    ],
    [t('viewer.performance.frameTime'), number(metrics.frameTimeMs, ' ms')],
    [t('viewer.performance.triangles'), number(metrics.triangles)],
    [t('viewer.performance.drawCalls'), number(metrics.drawCalls)],
    [t('viewer.performance.geometryMemory'), number(metrics.geometryMb, ' MB')],
    [t('viewer.performance.jsHeap'), number(metrics.jsHeapMb, ' MB')],
    [t('viewer.performance.lastLoad'), number(metrics.lastLoadMs, ' ms')],
    [t('viewer.performance.downloaded'), formatBytes(metrics.bytesLoaded, locale)],
    [t('viewer.performance.apiTime'), number(metrics.apiTimesMs.at(-1), ' ms')],
    [
      t('viewer.performance.errors'),
      `${metrics.renderErrors} / ${metrics.contextLost} / ${metrics.loadErrors}`,
    ],
  ];

  return (
    <div className="space-y-6">
      <PanelSection title={t('viewer.performance.quality')}>
        <fieldset className="space-y-1">
          <legend className="sr-only">{t('viewer.performance.quality')}</legend>
          {QUALITIES.map((quality) => (
            <label key={quality} className="flex items-center gap-2 text-sm">
              <input
                type="radio"
                name="viewer-quality"
                value={quality}
                checked={state.quality === quality}
                onChange={() => onQuality(quality)}
                className="accent-brand"
              />
              {t(`viewer.performance.qualityNames.${quality}` as MessageKey)}
            </label>
          ))}
        </fieldset>
        <CheckboxField
          label={t('viewer.performance.auto')}
          checked={state.autoQuality}
          onChecked={onAutoQuality}
        />
        {state.lodPending ? (
          <SmallButton onClick={() => void viewer.reloadForQuality()}>
            {t('viewer.performance.loadDetail')}
          </SmallButton>
        ) : null}
      </PanelSection>

      <PanelSection title={t('viewer.performance.metrics')}>
        <dl className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-1 text-sm">
          {rows.map(([label, value]) => (
            <div key={label} className="contents">
              <dt className="text-fg-muted">{label}</dt>
              <dd className="text-right font-medium tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
        <div className="flex flex-wrap gap-2">
          <SmallButton disabled={state.benchmarking} onClick={() => void measure()}>
            {state.benchmarking
              ? t('viewer.performance.benchmarking')
              : t('viewer.performance.benchmark')}
          </SmallButton>
          <SmallButton onClick={onExport}>{t('viewer.performance.export')}</SmallButton>
        </div>
        {benchmark ? (
          <p className="text-sm" role="status">
            {t('viewer.performance.benchmarkResult', {
              fps: number(benchmark.averageFps),
              p95: number(benchmark.p95FrameMs),
              worst: number(benchmark.worstFrameMs),
              frames: benchmark.frames,
            })}
          </p>
        ) : null}
        <p className="text-xs text-fg-muted">{t('viewer.performance.protocol')}</p>
      </PanelSection>
    </div>
  );
}
