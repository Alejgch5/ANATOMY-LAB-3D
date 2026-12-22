/**
 * Cola del progreso de las actividades (ADR 0043).
 *
 * Todo el progreso que se hace en la app (paso visto y actividad completada) pasa por aquí,
 * con o sin conexión: el evento se guarda en sync/<usuario>.json y se envía en lotes a
 * POST /api/v1/progress/sync/. Un evento sale de la cola cuando el servidor responde por él
 * (aplicado, repetido o rechazado); si no hay red, se queda y se reintenta más tarde. El
 * identificador lo genera la app: un reintento no aplica dos veces el mismo evento.
 *
 * La cola es por usuario: solo se envía con la sesión de quien la generó.
 */
import {
  ApiError,
  type SyncEvent,
  type SyncEventKind,
  type SyncResult,
  type SyncResultReason,
} from '@anatomy-lab/api-client';
import { randomUUID } from 'expo-crypto';

import { readJson, writeJson } from './storage';

/** Eventos por envío: el máximo que acepta el servidor. */
export const SYNC_BATCH_SIZE = 200;
/** Rechazos que se recuerdan para explicarlos en la pantalla de descargas. */
export const REJECTED_KEEP = 20;

export type ProgressInput =
  | { type: 'STEP'; kind: SyncEventKind; slug: string; version: number; position: number }
  | { type: 'COMPLETE'; kind: SyncEventKind; slug: string; version: number };

/**
 * Motivo de un rechazo: el del servidor; ``invalid`` si no aceptó el evento (400); ``null`` si
 * se rechazó en un envío cuya respuesta se perdió y el servidor no guardó el motivo.
 */
export type RejectionReason = SyncResultReason | 'invalid' | null;

export interface RejectedEvent {
  event: SyncEvent;
  reason: RejectionReason;
  at: string;
}

interface QueueFile {
  version: 1;
  pending: SyncEvent[];
  rejected: RejectedEvent[];
  lastSyncAt: string | null;
}

export interface QueueStatus {
  pending: number;
  rejected: RejectedEvent[];
  lastSyncAt: string | null;
}

export interface FlushResult {
  applied: number;
  duplicate: number;
  rejected: number;
  remaining: number;
  /** Error que detuvo el envío (sin red, sin sesión...); lo pendiente sigue en la cola. */
  error: unknown;
}

/** Envía un lote y devuelve el resultado de cada evento (en la app, la API). */
export type SendBatch = (events: SyncEvent[]) => Promise<SyncResult[]>;

const USER_ID = /^[\w-]{1,64}$/;

function queuePath(userId: string): string {
  if (!USER_ID.test(userId)) throw new Error(`Identificador de usuario no válido: ${userId}`);
  return `sync/${userId}.json`;
}

function readQueue(userId: string): QueueFile {
  const queue = readJson<QueueFile>(queuePath(userId));
  return queue?.version === 1 ? queue : { version: 1, pending: [], rejected: [], lastSyncAt: null };
}

function writeQueue(userId: string, queue: QueueFile): void {
  writeJson(queuePath(userId), queue);
}

/** Guarda un evento de progreso en la cola del usuario y lo devuelve. */
export function enqueueProgress(userId: string, input: ProgressInput, now = new Date()): SyncEvent {
  const event: SyncEvent = {
    id: randomUUID(),
    type: input.type,
    kind: input.kind,
    slug: input.slug,
    version: input.version,
    position: input.type === 'STEP' ? input.position : null,
    occurred_at: now.toISOString(),
  };
  const queue = readQueue(userId);
  queue.pending.push(event);
  writeQueue(userId, queue);
  return event;
}

export function queueStatus(userId: string): QueueStatus {
  const { pending, rejected, lastSyncAt } = readQueue(userId);
  return { pending: pending.length, rejected, lastSyncAt };
}

/**
 * Progreso de una actividad que todavía no se ha enviado: el último paso visto y si se
 * completó. Sirve para continuar donde se dejó sin conexión.
 */
export function pendingActivityProgress(
  userId: string,
  kind: SyncEventKind,
  slug: string,
  version: number,
): { position: number | null; completed: boolean } {
  const events = readQueue(userId).pending.filter(
    (event) => event.kind === kind && event.slug === slug,
  );
  const steps = events.filter((event) => event.type === 'STEP' && event.version === version);
  const last = steps.reduce<SyncEvent | null>(
    (latest, event) => (!latest || event.occurred_at >= latest.occurred_at ? event : latest),
    null,
  );
  return {
    position: last?.position ?? null,
    completed: events.some((event) => event.type === 'COMPLETE'),
  };
}

interface Outcome {
  event: SyncEvent;
  status: 'APPLIED' | 'DUPLICATE' | 'REJECTED';
  reason: RejectionReason;
}

function outcomesOf(batch: SyncEvent[], results: SyncResult[]): Outcome[] {
  const byId = new Map(results.map((result) => [result.id, result]));
  return batch.flatMap((event): Outcome[] => {
    const result = byId.get(event.id);
    if (!result) return [];
    // Repetido de un evento que se rechazó: la app no supo del rechazo (perdió la respuesta).
    const rejected =
      result.status === 'REJECTED' ||
      (result.status === 'DUPLICATE' && result.previous === 'REJECTED');
    return [
      {
        event,
        status: rejected ? 'REJECTED' : result.status,
        reason: rejected ? (result.reason ?? null) : null,
      },
    ];
  });
}

const isInvalid = (error: unknown) => error instanceof ApiError && error.status === 400;

async function sendBatch(batch: SyncEvent[], send: SendBatch): Promise<Outcome[]> {
  try {
    return outcomesOf(batch, await send(batch));
  } catch (error) {
    if (!isInvalid(error)) throw error;
    const [first] = batch;
    if (batch.length === 1 && first)
      return [{ event: first, status: 'REJECTED', reason: 'invalid' }];
    // Un evento que el servidor no acepta no puede bloquear la cola: se envían de uno en uno.
    const outcomes: Outcome[] = [];
    for (const event of batch) outcomes.push(...(await sendBatch([event], send)));
    return outcomes;
  }
}

/** Saca de la cola los eventos con respuesta y recuerda los rechazados. */
function settle(
  userId: string,
  outcomes: Outcome[],
  totals: Omit<FlushResult, 'remaining' | 'error'>,
) {
  const now = new Date().toISOString();
  const done = new Set(outcomes.map((outcome) => outcome.event.id));
  const queue = readQueue(userId);
  queue.pending = queue.pending.filter((event) => !done.has(event.id));
  for (const outcome of outcomes) {
    if (outcome.status === 'APPLIED') totals.applied += 1;
    else if (outcome.status === 'DUPLICATE') totals.duplicate += 1;
    else {
      totals.rejected += 1;
      queue.rejected.push({ event: outcome.event, reason: outcome.reason, at: now });
    }
  }
  queue.rejected = queue.rejected.slice(-REJECTED_KEEP);
  queue.lastSyncAt = now;
  writeQueue(userId, queue);
}

async function runFlush(userId: string, send: SendBatch): Promise<FlushResult> {
  const totals = { applied: 0, duplicate: 0, rejected: 0 };
  let error: unknown = null;
  for (;;) {
    // Se relee en cada vuelta: lo que se guarde durante el envío sale en el siguiente lote.
    const batch = readQueue(userId).pending.slice(0, SYNC_BATCH_SIZE);
    if (batch.length === 0) break;
    let outcomes: Outcome[];
    try {
      outcomes = await sendBatch(batch, send);
    } catch (cause) {
      error = cause;
      break;
    }
    settle(userId, outcomes, totals);
    if (outcomes.length === 0) {
      // Una respuesta sin ninguno de los eventos enviados: no se insiste en el mismo lote.
      error = new Error('La respuesta de la sincronización no incluye los eventos enviados.');
      break;
    }
  }
  return { ...totals, remaining: readQueue(userId).pending.length, error };
}

const flights = new Map<string, Promise<FlushResult>>();

/**
 * Envía la cola del usuario hasta vaciarla o hasta el primer error. Las llamadas simultáneas
 * para el mismo usuario comparten el envío en curso.
 */
export function flushQueue(userId: string, send: SendBatch): Promise<FlushResult> {
  const running = flights.get(userId);
  if (running) return running;
  const flight = runFlush(userId, send).finally(() => flights.delete(userId));
  flights.set(userId, flight);
  return flight;
}
