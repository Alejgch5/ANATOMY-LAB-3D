import type { AnatomicalRegion, AssetManifest } from '@anatomy-lab/api-client';
import type { ViewerState } from '@anatomy-lab/viewer-core';
import { Link } from 'react-router';

import { type MessageKey, useLocale, useT } from '../../i18n';
import { atlasPaths } from '../atlas/paths';
import { catalogName } from '../atlas/text';
import { STATIC_EDITION } from '../../static-edition/flag';

interface ViewerStatusBarProps {
  state: ViewerState;
  manifest: AssetManifest;
  regions: AnatomicalRegion[] | undefined;
  contextLost: boolean;
  /** Aviso informativo (p. ej., la estructura del enlace no está en este modelo). */
  notice?: string;
  onRetry: () => void;
}

/**
 * Título, región actual, aviso de contenido ficticio, progreso de carga, nivel de detalle y
 * errores.
 */
export function ViewerStatusBar({
  state,
  manifest,
  regions,
  contextLost,
  notice,
  onRetry,
}: ViewerStatusBarProps) {
  const t = useT();
  const locale = useLocale();
  const region = manifest.asset.region;
  const loadingFirst = state.status === 'loading' && !state.asset?.lod;
  const refining = state.status === 'loading' && Boolean(state.asset?.lod);
  const percent = Math.round(state.progress * 100);
  return (
    <div className="pointer-events-none absolute top-2 left-2 flex max-w-[min(calc(100%-1rem),20rem)] flex-col items-start gap-2 sm:top-3 sm:left-3 lg:max-w-md">
      <div className="pointer-events-auto rounded-xl border border-border bg-surface/90 px-2.5 py-1.5 shadow sm:px-3 sm:py-2">
        <Link to="/viewer" className="text-xs font-medium text-brand hover:underline">
          ← {t('viewer.page.back')}
        </Link>
        <h1 className="text-sm font-semibold sm:text-base">{manifest.asset.title}</h1>
        {region ? (
          <p className="text-xs">
            <Link to={atlasPaths.region(region)} className="text-fg-muted hover:underline">
              {t('viewer.page.region', { region: catalogName(regions, region, locale) })}
            </Link>
          </p>
        ) : null}
        {manifest.is_fictitious ? (
          <p className="mt-1 rounded bg-warning/15 px-2 py-0.5 text-[11px] font-semibold text-warning sm:py-1 sm:text-xs">
            {t('viewer.fictitious')}
          </p>
        ) : null}
        <p className="mt-1 text-xs text-fg-muted">
          {state.asset?.lod ? t('viewer.page.lod', { lod: state.asset.lod }) : null}
          {refining ? ` · ${t('viewer.page.refining')}` : null}
        </p>
      </div>
      {loadingFirst ? (
        <div className="pointer-events-auto w-64 rounded-xl border border-border bg-surface/90 px-3 py-2 shadow">
          <p className="text-sm">{t('viewer.page.loading', { percent })}</p>
          <div
            role="progressbar"
            aria-label={t('viewer.page.loading', { percent })}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percent}
            className="mt-2 h-1.5 overflow-hidden rounded bg-surface-muted"
          >
            <div className="h-full bg-brand transition-[width]" style={{ width: `${percent}%` }} />
          </div>
        </div>
      ) : null}
      {state.error ? (
        <div
          role="alert"
          className="pointer-events-auto flex flex-wrap items-center gap-2 rounded-xl border border-danger/40 bg-surface/95 px-3 py-2 text-sm text-danger shadow"
        >
          <span>
            {/* Sin servidor, un archivo que no llega suele ser cosa del alojamiento (ADR 0056). */}
            {STATIC_EDITION && state.error === 'http'
              ? t('staticEdition.modelUnavailable')
              : t(`viewer.errors.${state.error}` as MessageKey)}
          </span>
          <button
            type="button"
            onClick={onRetry}
            className="rounded-md border border-danger/60 px-2 py-1 text-xs font-semibold hover:bg-danger/10"
          >
            {t('viewer.errors.retry')}
          </button>
        </div>
      ) : null}
      {notice ? (
        <p
          role="status"
          className="pointer-events-auto rounded-xl bg-surface/95 px-3 py-2 text-sm text-warning shadow"
        >
          {notice}
        </p>
      ) : null}
      {contextLost ? (
        <p
          role="alert"
          className="pointer-events-auto rounded-xl bg-surface/95 px-3 py-2 text-sm text-warning shadow"
        >
          {t('viewer.errors.contextLost')}
        </p>
      ) : null}
      {state.status === 'ready' && state.structures.length === 0 ? (
        <p className="pointer-events-auto rounded-xl bg-surface/95 px-3 py-2 text-sm shadow">
          {t('viewer.page.noStructures')}
        </p>
      ) : null}
    </div>
  );
}
