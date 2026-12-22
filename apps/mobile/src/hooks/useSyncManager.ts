import { addNetworkStateListener } from 'expo-network';
import { useEffect } from 'react';
import { AppState } from 'react-native';

import { offlineKeys } from '../features/downloads/manager';
import { queryClient } from '../services/queryClient';
import { refreshSyncStatus, resumeSync, syncProgress } from '../services/sync';
import { useSessionStore } from '../stores/session';

/**
 * Sincroniza el progreso pendiente (ADR 0043) al abrir sesión, al recuperar la conexión y al
 * volver a la app; al recuperar la conexión también vuelve a comparar las versiones de las
 * descargas si su pantalla está abierta. Se monta una vez, en la raíz.
 */
export function useSyncManager(): void {
  useEffect(() => {
    refreshSyncStatus();
    const session = useSessionStore.subscribe((state, previous) => {
      if (state.user?.id !== previous.user?.id) refreshSyncStatus();
      if (state.status === 'authenticated' && previous.status !== 'authenticated') {
        void syncProgress();
      }
    });
    const network = addNetworkStateListener((state) => {
      // Solo un «no» explícito es falta de red: algunos sistemas no informan de todo.
      if (state.isConnected === false || state.isInternetReachable === false) return;
      void resumeSync();
      void queryClient.invalidateQueries({ queryKey: offlineKeys.packs });
    });
    const appState = AppState.addEventListener('change', (next) => {
      if (next === 'active') void resumeSync();
    });
    return () => {
      session();
      network.remove();
      appState.remove();
    };
  }, []);
}
