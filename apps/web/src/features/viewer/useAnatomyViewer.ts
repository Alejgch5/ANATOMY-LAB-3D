import {
  AnatomyViewer,
  type BrowserGltfParser,
  createGltfParser,
  type Locale,
  type QualityName,
  type ViewerState,
} from '@anatomy-lab/viewer-core';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';

export interface ViewerHandle {
  viewer: AnatomyViewer;
  parser: BrowserGltfParser;
}

export interface ViewerOptions {
  quality: QualityName;
  reducedMotion: boolean;
  locale: Locale;
}

/** Decodificadores servidos por la propia aplicación (ver vite-plugins/viewerAssets.ts). */
export const DECODER_PATH = `${import.meta.env.BASE_URL}decoders/`;

/**
 * Crea el núcleo del visor al montar y lo libera al desmontar. Se crea en un efecto (y no
 * durante el render) para que el modo estricto de React no reutilice un visor ya liberado.
 */
export function useAnatomyViewer(options: ViewerOptions): ViewerHandle | null {
  const [handle, setHandle] = useState<ViewerHandle | null>(null);
  const initial = useRef(options);

  useEffect(() => {
    const parser = createGltfParser({ decoderPath: DECODER_PATH });
    const viewer = new AnatomyViewer({ parser, ...initial.current });
    setHandle({ viewer, parser });
    return () => {
      viewer.dispose();
      setHandle(null);
    };
  }, []);

  return handle;
}

/** Estado observable del visor (se vuelve a renderizar solo cuando cambia). */
export function useViewerState(viewer: AnatomyViewer): ViewerState {
  return useSyncExternalStore(viewer.store.subscribe, viewer.store.getSnapshot);
}
