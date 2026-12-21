import type { BridgeEvent } from '@anatomy-lab/viewer-bridge/protocol';
import { useEffect, useRef } from 'react';

import { ModelViewer, type ViewerApi } from '../viewer/ModelViewer';

export interface QuestionViewerProps {
  assetId: string;
  /** Pregunta actual: al cambiar se aplica su resaltado. */
  questionKey: string;
  /** Spotter: estructuras señaladas (la selección queda fijada). */
  highlight: readonly string[];
  /** Identificación 3D: el toque elige una estructura. */
  pickable: boolean;
  onPick: (structureId: string | null) => void;
}

/**
 * Visor de las preguntas 3D (identificación y spotter), sin rótulos. Se monta una vez por
 * intento y aplica a cada pregunta su resaltado fijado o la selección libre.
 */
export function QuestionViewer({
  assetId,
  questionKey,
  highlight,
  pickable,
  onPick,
}: QuestionViewerProps) {
  const api = useRef<ViewerApi | null>(null);
  const latest = useRef({ highlight, pickable, onPick });
  // Siempre las props más recientes para los eventos de la página (antes de aplicar).
  useEffect(() => {
    latest.current = { highlight, pickable, onPick };
  });

  const apply = () => {
    const viewer = api.current;
    if (!viewer) return;
    const { highlight: ids } = latest.current;
    if (ids.length > 0) {
      viewer.send({ type: 'lockSelection', ids: [...ids] });
      viewer.send({ type: 'frame', ids: [...ids] });
    } else {
      viewer.send({ type: 'lockSelection', ids: null });
      viewer.send({ type: 'select', id: null });
      viewer.send({ type: 'frameAll' });
    }
  };

  useEffect(apply, [questionKey]);

  const onEvent = (event: BridgeEvent) => {
    if (event.type === 'pick' && latest.current.pickable) latest.current.onPick(event.structureId);
  };

  return (
    <ModelViewer
      assetId={assetId}
      onEvent={onEvent}
      onLoaded={(viewer) => {
        api.current = viewer;
        apply();
      }}
    />
  );
}
