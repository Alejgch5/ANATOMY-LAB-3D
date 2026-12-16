import { ApiError, type AssetManifest } from '@anatomy-lab/api-client';
import {
  detectQuality,
  type LabelsMode,
  QUALITY_PROFILES,
  type QualityName,
} from '@anatomy-lab/viewer-core';
import {
  type KeyboardEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react';
import { Link, useLocation, useParams, useSearchParams } from 'react-router';
import type { WebGLRenderer } from 'three';

import { Alert } from '../../components/ui/Alert';
import { Spinner } from '../../components/ui/Spinner';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { type MessageKey, useLocale, useT } from '../../i18n';
import { describeError } from '../../utils/errors';
import { useRegions, useSystems } from '../atlas/api';
import { STRUCTURE_PARAM } from '../atlas/paths';
import { localName } from '../atlas/text';
import { guideFromSearch } from '../learning/paths';
import { type TimedManifest, useManifest } from './api';
import {
  deviceContext,
  deviceHints,
  hasWebGL,
  jsHeapBytes,
  prefersReducedMotion,
  qualityFromSearch,
} from './device';
import { LabelsOverlay } from './LabelsOverlay';
import { LayersPanel } from './panels/LayersPanel';
import { PerformancePanel } from './panels/PerformancePanel';
import { SelectionPanel } from './panels/SelectionPanel';
import { StructuresPanel } from './panels/StructuresPanel';
import { ToolsPanel } from './panels/ToolsPanel';
import { QuickToolbar } from './QuickToolbar';
import { structureName } from './text';
import { useAnatomyViewer, useViewerState, type ViewerHandle } from './useAnatomyViewer';
import { ViewerCanvas } from './ViewerCanvas';
import { useViewerPreferences } from './viewerPreferences';
import { ViewerStatusBar } from './ViewerStatusBar';
import { ViewerTabs } from './ViewerTabs';
import { GuidePanel } from './guide/GuidePanel';
import { useGuide } from './guide/useGuide';

function PageMessage({ children }: { children: ReactNode }) {
  const t = useT();
  return (
    <section className="mx-auto w-full max-w-2xl space-y-4 px-4 py-12">
      {children}
      <Link to="/viewer" className="inline-block text-sm font-semibold text-brand hover:underline">
        {t('viewer.page.back')}
      </Link>
    </section>
  );
}

function downloadJson(name: string, data: unknown): void {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }),
  );
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

function ViewerWorkspace({ handle, timed }: { handle: ViewerHandle; timed: TimedManifest }) {
  const { viewer, parser } = handle;
  const manifest = timed.manifest;
  const t = useT();
  const locale = useLocale();
  const helpId = useId();
  const state = useViewerState(viewer);
  const systems = useSystems().data;
  const regions = useRegions().data;
  const preferences = useViewerPreferences();
  const [renderer, setRenderer] = useState<WebGLRenderer | null>(null);
  const [antialias, setAntialias] = useState(() => QUALITY_PROFILES[viewer.quality].antialias);
  const [contextLost, setContextLost] = useState(false);
  const [qualityNotice, setQualityNotice] = useState('');
  const loaded = useRef<AssetManifest | null>(null);
  const [searchParams] = useSearchParams();
  // Enlace profundo (?estructura=): se aplica una vez, cuando la estructura está en el modelo.
  const [requested] = useState(() => searchParams.get(STRUCTURE_PARAM));
  const preselected = useRef(false);
  const missing =
    requested !== null && state.structures.length > 0 && !viewer.registry.has(requested);
  const attached = renderer !== null;
  const animateCamera = preferences.animateCamera ?? !prefersReducedMotion();
  // Guía de una actividad (?leccion=, ?recorrido= o ?diseccion=; ADR 0030).
  const guide = useGuide(
    viewer,
    manifest.asset.id,
    state.structures.length > 0,
    guideFromSearch(searchParams),
  );
  const guideStep = guide?.item?.steps[guide.step];
  const guideNotice =
    guide?.item && guideStep
      ? t('learning.guide.announce', {
          step: guide.step + 1,
          total: guide.total,
          title:
            localName(guideStep.title, locale) ||
            (guideStep.structure ? localName(guideStep.structure.name, locale) : ''),
        })
      : '';

  useEffect(() => {
    viewer.setAutoQuality(preferences.autoQuality);
    viewer.setLabels(preferences.labels);
  }, [viewer, preferences.autoQuality, preferences.labels]);

  useEffect(() => {
    viewer.setLocale(locale);
  }, [viewer, locale]);

  // Se carga cuando el lienzo existe: las texturas KTX2 necesitan el renderer.
  useEffect(() => {
    if (!attached || loaded.current === manifest) return;
    loaded.current = manifest;
    viewer.recordApiTime(timed.durationMs);
    void viewer.loadManifest(manifest, { progressive: true });
  }, [attached, manifest, timed.durationMs, viewer]);

  useEffect(() => {
    if (!requested || preselected.current || state.structures.length === 0) return;
    preselected.current = true;
    if (!viewer.registry.has(requested)) return;
    viewer.select(requested);
    void viewer.focusSelection();
  }, [requested, state.structures, viewer]);

  useEffect(() => {
    if (!renderer) return undefined;
    const canvas = renderer.domElement;
    const lost = () => setContextLost(true);
    const restored = () => setContextLost(false);
    canvas.addEventListener('webglcontextlost', lost);
    canvas.addEventListener('webglcontextrestored', restored);
    return () => {
      canvas.removeEventListener('webglcontextlost', lost);
      canvas.removeEventListener('webglcontextrestored', restored);
    };
  }, [renderer]);

  useEffect(
    () =>
      viewer.events.on('qualitychange', ({ to, automatic }) => {
        if (automatic) {
          const quality = t(`viewer.performance.qualityNames.${to}` as MessageKey);
          setQualityNotice(t('viewer.performance.autoLowered', { quality }));
        }
      }),
    [viewer, t],
  );

  // Anuncio de la selección para lectores de pantalla (el color nunca es la única pista).
  const selectedNames = state.selection
    .map((id) => state.structures.find((entry) => entry.id === id))
    .filter((entry) => entry !== undefined)
    .map((entry) => structureName(entry, locale))
    .join(', ');
  const selectionNotice =
    state.selection.length === 0
      ? ''
      : state.selection.length === 1
        ? t('viewer.selection.announce', { name: selectedNames })
        : t('viewer.selection.announceCompare', { names: selectedNames });

  const onAttached = useCallback((gl: WebGLRenderer | null) => setRenderer(gl), []);

  function changeQuality(quality: QualityName) {
    viewer.setQuality(quality);
    preferences.setQuality(quality);
    setAntialias(QUALITY_PROFILES[quality].antialias);
  }

  function changeAnimateCamera(value: boolean) {
    viewer.setReducedMotion(!value);
    preferences.setAnimateCamera(value);
  }

  function changeLabels(mode: LabelsMode) {
    viewer.setLabels(mode);
    preferences.setLabels(mode);
  }

  function exportMetrics() {
    const report = viewer.metricsReport(
      { ...deviceContext(renderer?.getContext()), page: window.location.pathname },
      jsHeapBytes(),
    );
    downloadJson(`metricas-visor-${report.generatedAt.replace(/[:.]/g, '-')}.json`, report);
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (viewer.handleKey(event.key)) event.preventDefault();
  }

  const tabs = [
    ...(guide
      ? [
          {
            id: 'guide',
            label: t('learning.guide.tab'),
            content: <GuidePanel guide={guide} assetId={manifest.asset.id} />,
          },
        ]
      : []),
    {
      id: 'structures',
      label: t('viewer.tabs.structures'),
      content: (
        <StructuresPanel viewer={viewer} state={state} systems={systems} regions={regions} />
      ),
    },
    {
      id: 'layers',
      label: t('viewer.tabs.layers'),
      content: <LayersPanel viewer={viewer} state={state} />,
    },
    {
      id: 'tools',
      label: t('viewer.tabs.tools'),
      content: (
        <ToolsPanel
          viewer={viewer}
          state={state}
          animateCamera={animateCamera}
          onAnimateCamera={changeAnimateCamera}
          onLabels={changeLabels}
        />
      ),
    },
    {
      id: 'performance',
      label: t('viewer.tabs.performance'),
      content: (
        <PerformancePanel
          viewer={viewer}
          state={state}
          onQuality={changeQuality}
          onAutoQuality={(value) => {
            viewer.setAutoQuality(value);
            preferences.setAutoQuality(value);
          }}
          onExport={exportMetrics}
        />
      ),
    },
  ];

  return (
    <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
      {/* Móvil: lienzo, ficha y paneles apilados. lg: paneles a la izquierda y la ficha sobre el
          lienzo. xl: tres columnas (paneles, lienzo y ficha), sin tapar el modelo. */}
      <section className="relative order-1 flex flex-col lg:order-2 lg:min-h-0 lg:flex-1 xl:flex-row">
        <div className="relative h-[55dvh] shrink-0 bg-[#0b1220] lg:absolute lg:inset-0 lg:h-auto xl:relative xl:inset-auto xl:min-w-0 xl:flex-1">
          <div
            tabIndex={0}
            role="application"
            aria-label={t('viewer.page.canvasLabel', { title: manifest.asset.title })}
            aria-describedby={helpId}
            onKeyDown={onKeyDown}
            data-testid="viewer-canvas"
            className="absolute inset-0 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
          >
            <ViewerCanvas
              viewer={viewer}
              parser={parser}
              quality={state.quality}
              antialias={antialias}
              axisLabels={[
                t('viewer.tools.axes.x'),
                t('viewer.tools.axes.y'),
                t('viewer.tools.axes.z'),
              ]}
              onAttached={onAttached}
            />
          </div>
          <LabelsOverlay viewer={viewer} />
          <ViewerStatusBar
            state={state}
            manifest={manifest}
            regions={regions}
            contextLost={contextLost}
            notice={missing ? t('viewer.page.structureMissing') : ''}
            onRetry={() => void viewer.loadManifest(manifest, { progressive: true })}
          />
          {/* Barra rápida y licencia apiladas: nunca se solapan, sea cual sea la anchura. */}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col gap-1.5 px-3 pb-2">
            <QuickToolbar viewer={viewer} state={state} />
            <p className="max-w-[calc(100%-9rem)] text-[11px] leading-snug text-[#9fb0c8]">
              {t('viewer.list.license')}: {manifest.provenance.license} ·{' '}
              {manifest.provenance.attribution}
            </p>
          </div>
          <p id={helpId} className="sr-only">
            {t('viewer.page.canvasHelp')}
          </p>
        </div>
        {state.selection.length > 0 ? (
          <aside
            aria-label={t('viewer.page.selectionPanel')}
            className="border-b border-border bg-surface p-4 lg:absolute lg:top-3 lg:right-3 lg:max-h-[calc(100%-1.5rem)] lg:w-80 lg:overflow-y-auto lg:rounded-xl lg:border lg:bg-surface/95 lg:shadow-lg xl:static xl:max-h-none xl:w-[22rem] xl:shrink-0 xl:rounded-none xl:border-0 xl:border-l xl:bg-surface xl:shadow-none"
          >
            <SelectionPanel viewer={viewer} state={state} systems={systems} regions={regions} />
          </aside>
        ) : null}
      </section>
      <aside
        aria-label={t('viewer.page.panels')}
        className="order-2 flex min-h-[24rem] flex-col border-t border-border bg-surface lg:order-1 lg:min-h-0 lg:w-[22rem] lg:shrink-0 lg:border-t-0 lg:border-r"
      >
        <ViewerTabs label={t('viewer.page.panels')} tabs={tabs} />
      </aside>
      <div aria-live="polite" className="sr-only">
        {selectionNotice}
      </div>
      <div aria-live="polite" className="sr-only">
        {qualityNotice}
      </div>
      <div aria-live="polite" className="sr-only">
        {guideNotice}
      </div>
    </div>
  );
}

/** Visor 3D de un activo publicado (/viewer/:assetId). Público: no requiere suscripción. */
export function ViewerPage() {
  const { assetId = '' } = useParams();
  const t = useT();
  const locale = useLocale();
  const { search } = useLocation();
  const manifest = useManifest(assetId);
  const [initial] = useState(() => {
    const { quality, animateCamera } = useViewerPreferences.getState();
    return {
      quality: qualityFromSearch(search) ?? quality ?? detectQuality(deviceHints()),
      reducedMotion: animateCamera === null ? prefersReducedMotion() : !animateCamera,
      locale,
    };
  });
  const [webgl] = useState(hasWebGL);
  const handle = useAnatomyViewer(initial);
  useDocumentTitle(
    manifest.data
      ? t('viewer.page.title', { title: manifest.data.manifest.asset.title })
      : t('viewer.nav'),
  );

  if (!webgl) {
    return (
      <PageMessage>
        <Alert tone="error">{t('viewer.page.noWebgl')}</Alert>
      </PageMessage>
    );
  }
  if (manifest.isError) {
    const notFound = manifest.error instanceof ApiError && manifest.error.status === 404;
    return (
      <PageMessage>
        <Alert tone="error">
          {notFound
            ? t('viewer.page.notFound')
            : `${t('viewer.page.manifestError')} ${describeError(manifest.error, t)}`}
        </Alert>
      </PageMessage>
    );
  }
  if (!manifest.data || !handle) {
    return (
      <PageMessage>
        <Spinner label={t('viewer.page.loadingManifest')} />
      </PageMessage>
    );
  }
  return <ViewerWorkspace key={assetId} handle={handle} timed={manifest.data} />;
}
