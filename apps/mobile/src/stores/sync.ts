import { create } from 'zustand';

import type { RejectedEvent } from '../offline/syncQueue';

/** Estado de la cola de progreso del usuario de la sesión, para mostrarlo en la interfaz. */
export interface SyncState {
  pending: number;
  rejected: RejectedEvent[];
  lastSyncAt: string | null;
  syncing: boolean;
  /** El último envío no terminó (sin conexión, sin sesión o error del servidor). */
  failed: boolean;
  update: (patch: Partial<Omit<SyncState, 'update'>>) => void;
}

export const useSyncStore = create<SyncState>()((set) => ({
  pending: 0,
  rejected: [],
  lastSyncAt: null,
  syncing: false,
  failed: false,
  update: (patch) => set(patch),
}));
