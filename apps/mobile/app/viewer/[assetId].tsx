import type { BridgeEvent } from '@anatomy-lab/viewer-bridge/protocol';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';

import { ModelViewer, type ViewerApi } from '../../src/features/viewer/ModelViewer';
import { type Selection, ViewerOverlay } from '../../src/features/viewer/ViewerOverlay';

/** Visor 3D táctil de un modelo; con ?select= abre la estructura seleccionada y encuadrada. */
export default function ViewerScreen() {
  const { assetId, select } = useLocalSearchParams<{ assetId: string; select?: string }>();
  const [selection, setSelection] = useState<Selection | null>(null);

  const onEvent = useCallback((event: BridgeEvent) => {
    if (event.type !== 'pick') return;
    const side =
      event.laterality === 'LEFT' || event.laterality === 'RIGHT' ? event.laterality : null;
    setSelection(event.structureId ? { id: event.structureId, laterality: side } : null);
  }, []);

  const onLoaded = useCallback(
    ({ send }: ViewerApi) => {
      if (!select) return;
      send({ type: 'select', id: select });
      send({ type: 'frame', ids: [select] });
      setSelection({ id: select, laterality: null });
    },
    [select],
  );

  return (
    <ModelViewer assetId={assetId} onEvent={onEvent} onLoaded={onLoaded}>
      {(api) => (
        <>
          <Stack.Screen options={{ title: api.manifest.asset.title }} />
          <ViewerOverlay
            manifest={api.manifest}
            state={api.state}
            send={api.send}
            selection={selection}
            onClearSelection={() => setSelection(null)}
          />
        </>
      )}
    </ModelViewer>
  );
}
