/**
 * Sincronización del progreso (ADR 0043): guarda cada evento en la cola del usuario y la
 * envía a la API cuando hay sesión y conexión.
 */
import { ApiError, type SyncEvent, type SyncResult } from '@anatomy-lab/api-client';

import {
  enqueueProgress,
  type FlushResult,
  flushQueue,
  type ProgressInput,
  queueStatus,
} from '../offline/syncQueue';
import { useSessionStore } from '../stores/session';
import { useSyncStore } from '../stores/sync';
import { createHttpClient, unwrap } from './http';
import { queryClient } from './queryClient';
import { refreshSession } from './session';

/** La sesión ya no es la del usuario de la cola: sus eventos esperan a que vuelva a entrar. */
export class SessionChangedError extends Error {
  constructor() {
    super('La sesión cambió durante la sincronización.');
    this.name = 'SessionChangedError';
  }
}

// Sin el middleware de reintento: aquí se elige el token, siempre el del dueño de la cola.
const syncClient = createHttpClient();

async function post(token: string, events: SyncEvent[]): Promise<SyncResult[]> {
  const response = await unwrap(
    syncClient.POST('/api/v1/progress/sync/', {
      body: { events },
      headers: { Authorization: `Bearer ${token}` },
    }),
  );
  return response.results;
}

/**
 * Envía un lote con la sesión de ``userId``. Si el token caducó (o la app está en modo sin
 * conexión) renueva la sesión y solo reintenta si sigue siendo la del mismo usuario.
 */
export async function sendProgressBatch(
  userId: string,
  events: SyncEvent[],
): Promise<SyncResult[]> {
  const session = useSessionStore.getState();
  if (session.user?.id !== userId) throw new SessionChangedError();
  if (session.accessToken) {
    try {
      return await post(session.accessToken, events);
    } catch (error) {
      if (!(error instanceof ApiError && error.status === 401)) throw error;
    }
  }
  const renewed = await refreshSession();
  if (renewed?.user.id !== userId) throw new SessionChangedError();
  return post(renewed.access, events);
}

/** Refleja en la interfaz la cola del usuario de la sesión. */
export function refreshSyncStatus(): void {
  const user = useSessionStore.getState().user;
  useSyncStore
    .getState()
    .update(user ? queueStatus(user.id) : { pending: 0, rejected: [], lastSyncAt: null });
}

let running: Promise<void> | null = null;
let again = false;

async function drain(): Promise<void> {
  const store = useSyncStore.getState();
  do {
    again = false;
    const userId = useSessionStore.getState().user?.id;
    if (!userId) return;
    store.update({ syncing: true });
    let result: FlushResult;
    try {
      result = await flushQueue(userId, (events) => sendProgressBatch(userId, events));
    } finally {
      store.update({ syncing: false });
    }
    store.update({ ...queueStatus(userId), failed: result.error !== null });
    if (result.applied + result.duplicate + result.rejected > 0) {
      void queryClient.invalidateQueries({ queryKey: ['progress'] });
    }
    if (result.error !== null) return;
  } while (again);
}

/**
 * Envía la cola del usuario de la sesión. Si ya hay un envío en curso, se repite al terminar
 * (para lo que se haya guardado entretanto).
 */
export function syncProgress(): Promise<void> {
  if (running) {
    again = true;
    return running;
  }
  running = drain().finally(() => {
    running = null;
  });
  return running;
}

/**
 * Guarda un paso visto o una actividad completada y lo envía si se puede. Sin sesión no hay
 * progreso que guardar: devuelve false.
 */
export function recordProgress(input: ProgressInput): boolean {
  const user = useSessionStore.getState().user;
  if (!user) return false;
  enqueueProgress(user.id, input);
  refreshSyncStatus();
  void syncProgress();
  return true;
}

/**
 * Al recuperar la conexión o volver a la app: en modo sin conexión intenta renovar la sesión
 * (al conseguirlo se sincroniza, ver useSyncManager); con sesión, envía lo pendiente.
 */
export async function resumeSync(): Promise<void> {
  const { status } = useSessionStore.getState();
  if (status === 'offline') {
    await refreshSession().catch(() => null);
    return;
  }
  if (status === 'authenticated') await syncProgress();
}
