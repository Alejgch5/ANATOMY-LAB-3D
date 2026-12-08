import type { AnatomyViewer } from '@anatomy-lab/viewer-core';
import { useEffect, useRef } from 'react';

/**
 * Etiquetas HTML sobre el lienzo. Se recolocan en cada fotograma escribiendo directamente
 * en el DOM (sin renderizar React 60 veces por segundo). Son decorativas para lectores de
 * pantalla: el panel de selección ofrece el nombre accesible.
 */
export function LabelsOverlay({ viewer }: { viewer: AnatomyViewer }) {
  const container = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = container.current;
    if (!root) return undefined;
    const elements = new Map<string, HTMLSpanElement>();
    const update = () => {
      const positions = viewer.labelPositions(root.clientWidth, root.clientHeight);
      const seen = new Set<string>();
      for (const label of positions) {
        seen.add(label.key);
        let element = elements.get(label.key);
        if (!element) {
          element = document.createElement('span');
          element.className =
            'absolute top-0 left-0 rounded bg-surface/85 px-1.5 py-0.5 text-xs font-medium whitespace-nowrap text-fg shadow';
          element.dataset.structureId = label.structureId;
          root.append(element);
          elements.set(label.key, element);
        }
        element.textContent = label.text;
        element.hidden = !label.visible;
        element.style.transform = `translate(${Math.round(label.x)}px, ${Math.round(label.y)}px) translate(-50%, -120%)`;
      }
      for (const [id, element] of elements) {
        if (!seen.has(id)) {
          element.remove();
          elements.delete(id);
        }
      }
    };
    const off = viewer.events.on('frame', update);
    update();
    return () => {
      off();
      for (const element of elements.values()) element.remove();
    };
  }, [viewer]);

  return (
    <div
      ref={container}
      aria-hidden="true"
      data-testid="viewer-labels"
      className="pointer-events-none absolute inset-0 overflow-hidden"
    />
  );
}
