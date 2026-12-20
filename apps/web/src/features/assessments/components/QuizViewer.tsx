import { detectQuality } from '@anatomy-lab/viewer-core';
import { type KeyboardEvent, useCallback, useEffect, useRef, useState } from 'react';
import type { WebGLRenderer } from 'three';

import { Alert } from '../../../components/ui/Alert';
import { Spinner } from '../../../components/ui/Spinner';
import { useLocale, useT } from '../../../i18n';
import { useManifest } from '../../viewer/api';
import { deviceHints, hasWebGL, prefersReducedMotion } from '../../viewer/device';
import { LayersPanel } from '../../viewer/panels/LayersPanel';
import { useAnatomyViewer, useViewerState, type ViewerHandle } from '../../viewer/useAnatomyViewer';
import { ViewerCanvas } from '../../viewer/ViewerCanvas';
import { useViewerPreferences } from '../../viewer/viewerPreferences';

export interface QuizViewerProps {
  assetId: string;
  /** Pregunta en pantalla (cambia el encuadre y el resaltado). */
  questionKey: string;
  /**
   * Estructuras resaltadas: las de la estación en el spotter y, después de contestar una
   * identificación, las respuestas correctas.
   */
  highlight: string[];
  /** Identificación en curso: el clic señala una estructura. */
  pickable: boolean;
  /** Estructura señalada por el estudiante (identificación). */
  picked: string | null;
  onPick: (structureId: string | null) => void;
}

/**
 * Visor del examen (ADR 0040): el modelo sin nombres, etiquetas ni ficha. En el spotter el
 * resaltado es la pregunta y no se puede cambiar; en la identificación el clic es la respuesta.
 */
export function QuizViewer(props: QuizViewerProps) {
  const t = useT();
  const locale = useLocale();
  const manifest = useManifest(props.assetId);
  const [initial] = useState(() => {
    const { quality, animateCamera } = useViewerPreferences.getState();
    return {
      quality: quality ?? detectQuality(deviceHints()),
      reducedMotion: animateCamera === null ? prefersReducedMotion() : !animateCamera,
      locale,
    };
  });
  const [webgl] = useState(hasWebGL);
  const handle = useAnatomyViewer(initial);

  if (!webgl) return <Alert tone="error">{t('assessments.attempt.noWebgl')}</Alert>;
  if (manifest.isError) return <Alert tone="error">{t('assessments.attempt.modelError')}</Alert>;
  if (!manifest.data || !handle) return <Spinner label={t('assessments.attempt.modelLoading')} />;
  return <QuizWorkspace handle={handle} manifest={manifest.data.manifest} {...props} />;
}

function QuizWorkspace({
  handle,
  manifest,
  questionKey,
  highlight,
  pickable,
  picked,
  onPick,
}: QuizViewerProps & {
  handle: ViewerHandle;
  manifest: NonNullable<ReturnType<typeof useManifest>['data']>['manifest'];
}) {
  const { viewer, parser } = handle;
  const t = useT();
  const state = useViewerState(viewer);
  const [renderer, setRenderer] = useState<WebGLRenderer | null>(null);
  const loaded = useRef(false);
  const framed = useRef<string | null>(null);
  const ready = state.structures.length > 0;
  // Selección que corresponde a la pregunta: el resaltado o lo que señaló el estudiante.
  const wanted = highlight.length > 0 ? highlight : picked ? [picked] : [];
  const wantedKey = wanted.join(',');
  const wantedRef = useRef(wanted);
  const pickableRef = useRef(pickable);
  const onPickRef = useRef(onPick);

  // Lo último que pidió la pregunta, para el manejador de clics (que no se vuelve a suscribir).
  useEffect(() => {
    wantedRef.current = wanted;
    pickableRef.current = pickable;
    onPickRef.current = onPick;
  });

  useEffect(() => {
    // Sin nombres en el examen: ni etiquetas ni ficha.
    viewer.setLabels('none');
  }, [viewer]);

  useEffect(() => {
    if (!renderer || loaded.current) return;
    loaded.current = true;
    void viewer.loadManifest(manifest, { progressive: true });
  }, [renderer, manifest, viewer]);

  // Cada clic: en la identificación es la respuesta; si no, se restaura el resaltado.
  useEffect(
    () =>
      viewer.events.on('pick', ({ structureId }) => {
        if (pickableRef.current) onPickRef.current(structureId);
        else viewer.setSelection(wantedRef.current);
      }),
    [viewer],
  );

  useEffect(() => {
    if (!ready) return;
    viewer.setSelection(wantedRef.current);
    // Se encuadra una vez por pregunta (y al revelar la respuesta), no en cada clic.
    const frameKey = `${questionKey}|${highlight.join(',')}`;
    if (highlight.length > 0 && framed.current !== frameKey) {
      framed.current = frameKey;
      void viewer.frameStructures(highlight);
    }
  }, [ready, wantedKey, questionKey, highlight, viewer]);

  const onAttached = useCallback((gl: WebGLRenderer | null) => setRenderer(gl), []);

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (viewer.handleKey(event.key)) event.preventDefault();
  }

  const percent = Math.round(state.progress * 100);
  return (
    <div className="space-y-2">
      <div className="relative h-[50dvh] min-h-72 overflow-hidden rounded-xl bg-[#0b1220]">
        <div
          tabIndex={0}
          role="application"
          aria-label={t('assessments.attempt.canvasLabel')}
          onKeyDown={onKeyDown}
          data-testid="quiz-canvas"
          className="absolute inset-0 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
        >
          <ViewerCanvas
            viewer={viewer}
            parser={parser}
            quality={state.quality}
            antialias={false}
            axisLabels={[
              t('viewer.tools.axes.x'),
              t('viewer.tools.axes.y'),
              t('viewer.tools.axes.z'),
            ]}
            onAttached={onAttached}
          />
        </div>
        {state.status === 'loading' && !ready ? (
          <div className="pointer-events-none absolute top-2 left-2 rounded-lg bg-surface/90 px-3 py-1.5 text-sm">
            {t('assessments.attempt.modelLoading')} {percent > 0 ? `${percent} %` : ''}
          </div>
        ) : null}
        {state.status === 'error' ? (
          <div className="absolute inset-x-2 top-2">
            <Alert tone="error">{t('assessments.attempt.modelError')}</Alert>
          </div>
        ) : null}
      </div>
      <details className="rounded-xl border border-border p-3">
        <summary className="cursor-pointer text-sm font-medium">
          {t('assessments.attempt.layers')}
        </summary>
        <div className="pt-3">
          <LayersPanel viewer={viewer} state={state} />
        </div>
      </details>
    </div>
  );
}
