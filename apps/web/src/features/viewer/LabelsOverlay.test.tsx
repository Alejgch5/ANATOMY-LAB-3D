import { AnatomyViewer } from '@anatomy-lab/viewer-core';
import { act, render, screen } from '@testing-library/react';
import { PerspectiveCamera, Scene } from 'three';
import { describe, expect, it, vi } from 'vitest';

import { fakeParser, IDS, viewerManifest } from '../../test/viewer';
import { LabelsOverlay } from './LabelsOverlay';

async function loadedViewer() {
  const viewer = new AnatomyViewer({
    parser: fakeParser(),
    quality: 'LOW',
    fetch: () => Promise.resolve(new Response(new Uint8Array(4))),
  });
  await viewer.loadManifest(viewerManifest());
  const camera = new PerspectiveCamera(45, 1, 0.01, 100);
  const canvas = document.createElement('canvas');
  viewer.attach({
    renderer: {
      setPixelRatio: vi.fn(),
      shadowMap: { enabled: false },
      localClippingEnabled: false,
      toneMapping: 0,
      toneMappingExposure: 1,
      outputColorSpace: '',
      info: {
        autoReset: true,
        reset: vi.fn(),
        render: { calls: 0, triangles: 0 },
        memory: { geometries: 0, textures: 0 },
      },
      domElement: canvas,
    },
    scene: new Scene(),
    camera,
    domElement: canvas,
  });
  return viewer;
}

describe('LabelsOverlay', () => {
  it('coloca etiquetas decorativas y las retira cuando dejan de mostrarse', async () => {
    const viewer = await loadedViewer();
    render(<LabelsOverlay viewer={viewer} />);
    const overlay = screen.getByTestId('viewer-labels');
    expect(overlay).toHaveAttribute('aria-hidden', 'true');
    expect(overlay.children).toHaveLength(0);

    act(() => {
      viewer.select(IDS.muscle);
      viewer.update(0.016);
    });
    expect(overlay.children).toHaveLength(1);
    expect(overlay.textContent).toBe('[FICTICIO] Músculo de ejemplo');

    act(() => {
      viewer.setLabels('all');
      viewer.update(0.016);
    });
    expect(overlay.children).toHaveLength(4);

    act(() => {
      viewer.setLabels('none');
      viewer.update(0.016);
    });
    expect(overlay.children).toHaveLength(0);
    viewer.dispose();
  });
});
