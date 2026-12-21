/**
 * Visor 3D completo (pantalla del visor y preguntas): prepara la página y el modelo, monta la
 * WebView y entrega el puente a quien lo usa. Recarga la página si el sistema la cierra.
 */
import type { AssetManifest } from '@anatomy-lab/api-client';
import type { BridgeCommand, BridgeEvent, BridgeState } from '@anatomy-lab/viewer-bridge/protocol';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ErrorState, LoadingState, Notice } from '../../components';
import { useLocale, useT } from '../../i18n';
import { OfflineUnavailableError } from '../../offline/fallback';
import { IntegrityError } from '../../offline/models';
import { usePreferences } from '../../stores/preferences';
import { SPACE, usePalette } from '../../theme';
import { trace } from '../../diagnostics';
import { useViewerBridge } from './useViewerBridge';
import { ViewerHost } from './ViewerHost';
import { prepareViewerModel, type ViewerModel } from './viewerModel';
import { prepareViewerPage, type ViewerPage } from './viewerPage';

export interface ViewerApi {
  send: (command: BridgeCommand) => void;
  state: BridgeState | null;
  manifest: AssetManifest;
}

export interface ModelViewerProps {
  assetId: string;
  onEvent?: (event: BridgeEvent) => void;
  /** Se llama cuando el modelo ya se ve (p. ej., para seleccionar una estructura). */
  onLoaded?: (api: ViewerApi) => void;
  children?: (api: ViewerApi) => React.ReactNode;
}

type Phase =
  | { kind: 'preparing'; progress: number }
  | { kind: 'ready'; page: ViewerPage; model: ViewerModel }
  | { kind: 'failed'; error: unknown };

export function ModelViewer({ assetId, onEvent, onLoaded, children }: ModelViewerProps) {
  const t = useT();
  const locale = useLocale();
  const palette = usePalette();
  const quality = usePreferences((state) => state.quality);
  const [attempt, setAttempt] = useState(0);
  const [crashed, setCrashed] = useState(false);
  // Cada cierre del proceso web monta una WebView nueva: en Android la que perdió su proceso
  // queda inservible y no se puede recargar.
  const [generation, setGeneration] = useState(0);
  const bridge = useViewerBridge(onEvent);
  const { send, reset, status, webview, onMessage } = bridge;
  // Cada petición (modelo, calidad e intento) tiene su clave: un resultado de una petición
  // anterior no se muestra y el estado «preparando» se deriva sin efectos.
  const key = `${assetId}|${quality}|${attempt}`;
  const [result, setResult] = useState<{ key: string; phase: Phase } | null>(null);
  const [progress, setProgress] = useState<{ key: string; value: number } | null>(null);

  useEffect(() => {
    trace(`visor: preparando ${key}`);
    let active = true;
    Promise.all([
      prepareViewerPage(),
      prepareViewerModel(assetId, quality, (value) => {
        if (active) setProgress({ key, value });
      }),
    ])
      .then(([page, model]) => {
        if (active) setResult({ key, phase: { kind: 'ready', page, model } });
      })
      .catch((error: unknown) => {
        if (active) setResult({ key, phase: { kind: 'failed', error } });
      });
    return () => {
      active = false;
      trace(`visor: fin de ${key}`);
    };
  }, [assetId, quality, key]);

  const phase: Phase =
    result?.key === key
      ? result.phase
      : { kind: 'preparing', progress: progress?.key === key ? progress.value : 0 };

  const manifestPath = phase.kind === 'ready' ? phase.model.manifestPath : null;
  // Cada vez que la página está lista (también tras recargarla), se le pide el modelo.
  useEffect(() => {
    if (status.ready && manifestPath) send({ type: 'load', manifestUrl: manifestPath });
  }, [status.ready, manifestPath, send]);

  const manifest = phase.kind === 'ready' ? phase.model.manifest : null;
  useEffect(() => {
    if (status.loaded && manifest) onLoaded?.({ send, state: status.state, manifest });
    // Solo al terminar de cargar (no en cada cambio de estado).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status.loaded, manifest]);

  const onCrash = () => {
    console.warn('[visor] El sistema cerró el proceso de la WebView: se monta una nueva.');
    setCrashed(true);
    reset();
    setGeneration((value) => value + 1);
  };

  if (phase.kind === 'failed') {
    const error = phase.error;
    if (error instanceof OfflineUnavailableError) {
      return (
        <View style={styles.padded}>
          <Notice tone="warning" text={t('common.offlineUnavailable')} />
        </View>
      );
    }
    const reason = error instanceof IntegrityError ? t('downloads.integrity') : t('common.error');
    return (
      <ErrorState
        message={t('viewer.error', { reason })}
        onRetry={() => setAttempt((value) => value + 1)}
      />
    );
  }
  if (phase.kind === 'preparing') {
    return (
      <LoadingState
        label={
          phase.progress > 0 && phase.progress < 1
            ? t('viewer.downloading', { percent: Math.round(phase.progress * 100) })
            : t('viewer.preparing')
        }
      />
    );
  }
  const api: ViewerApi = { send, state: status.state, manifest: phase.model.manifest };
  return (
    <View style={[styles.fill, { backgroundColor: palette.viewer }]}>
      <ViewerHost
        key={generation}
        page={phase.page}
        webview={webview}
        quality={quality}
        locale={locale}
        onMessage={onMessage}
        onCrash={onCrash}
      />
      {status.webgl === false ? (
        <View style={[styles.overlay, styles.padded]}>
          <Notice tone="danger" text={t('viewer.noWebgl')} />
        </View>
      ) : null}
      {status.error ? (
        <View style={[styles.overlay, styles.padded]}>
          <Notice tone="danger" text={t('viewer.error', { reason: status.error.message })} />
        </View>
      ) : null}
      {crashed && !status.loaded ? (
        <View style={[styles.overlay, styles.padded]}>
          <Notice tone="warning" text={t('viewer.crashed')} />
        </View>
      ) : null}
      {!status.loaded && !status.error && status.webgl !== false ? (
        <View style={styles.overlay} pointerEvents="none">
          <LoadingState label={t('viewer.loading')} />
        </View>
      ) : null}
      {children?.(api)}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  padded: { padding: SPACE.lg },
  overlay: { position: 'absolute', top: 0, left: 0, right: 0 },
});
