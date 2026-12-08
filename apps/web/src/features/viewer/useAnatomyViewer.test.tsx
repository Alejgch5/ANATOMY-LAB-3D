import type * as ViewerCore from '@anatomy-lab/viewer-core';
import { renderHook, waitFor } from '@testing-library/react';
import { StrictMode } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { useAnatomyViewer, useViewerState } from './useAnatomyViewer';

const parsers: { dispose: ReturnType<typeof vi.fn> }[] = [];

vi.mock('@anatomy-lab/viewer-core', async (importOriginal) => {
  const actual = await importOriginal<typeof ViewerCore>();
  const { fakeParser } = await import('../../test/viewer');
  return {
    ...actual,
    createGltfParser: () => {
      const parser = fakeParser();
      parsers.push(parser);
      return parser;
    },
  };
});

describe('useAnatomyViewer', () => {
  it('en modo estricto crea un visor vivo y libera el descartado y el final', async () => {
    const { result, unmount } = renderHook(
      () => useAnatomyViewer({ quality: 'MEDIUM', reducedMotion: true, locale: 'en' }),
      { wrapper: StrictMode },
    );
    await waitFor(() => expect(result.current).not.toBeNull());
    expect(result.current?.viewer.quality).toBe('MEDIUM');
    // El modo estricto monta, desmonta y vuelve a montar: el primer visor ya se liberó.
    expect(parsers).toHaveLength(2);
    expect(parsers[0]?.dispose).toHaveBeenCalled();
    expect(parsers[1]?.dispose).not.toHaveBeenCalled();
    unmount();
    expect(parsers[1]?.dispose).toHaveBeenCalled();
  });

  it('useViewerState sigue el estado del núcleo', async () => {
    const { result } = renderHook(() =>
      useAnatomyViewer({ quality: 'LOW', reducedMotion: false, locale: 'es' }),
    );
    await waitFor(() => expect(result.current).not.toBeNull());
    const viewer = result.current?.viewer;
    if (!viewer) throw new Error('sin visor');
    const state = renderHook(() => useViewerState(viewer));
    expect(state.result.current.labels).toBe('selection');
  });
});
