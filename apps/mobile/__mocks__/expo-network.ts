/** Doble de expo-network para las pruebas: el estado de la red se cambia desde cada prueba. */
import { useSyncExternalStore } from 'react';

export interface NetworkState {
  type?: string;
  isConnected?: boolean;
  isInternetReachable?: boolean;
}

type Listener = (state: NetworkState) => void;

const ONLINE: NetworkState = { type: 'WIFI', isConnected: true, isInternetReachable: true };
let state: NetworkState = ONLINE;
const listeners = new Set<Listener>();

export const __network = {
  reset() {
    state = ONLINE;
    listeners.clear();
  },
  set(next: NetworkState) {
    state = next;
    for (const listener of [...listeners]) listener(next);
  },
  listeners: () => listeners.size,
};

export function getNetworkStateAsync(): Promise<NetworkState> {
  return Promise.resolve(state);
}

export function addNetworkStateListener(listener: Listener): { remove: () => void } {
  listeners.add(listener);
  return { remove: () => listeners.delete(listener) };
}

export function useNetworkState(): NetworkState {
  return useSyncExternalStore(
    (onChange) => {
      listeners.add(onChange);
      return () => listeners.delete(onChange);
    },
    () => state,
  );
}
