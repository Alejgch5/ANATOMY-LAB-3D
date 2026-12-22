import { ApiError, networkError, type SyncEvent, type SyncResult } from '@anatomy-lab/api-client';

import { fileSystemMock } from '../test/mocks';
import { readJson } from './storage';
import {
  enqueueProgress,
  flushQueue,
  pendingActivityProgress,
  queueStatus,
  REJECTED_KEEP,
  type SendBatch,
  SYNC_BATCH_SIZE,
} from './syncQueue';

const fs = fileSystemMock();
const ANA = '90000000-0000-4000-8000-000000000001';
const LUIS = '90000000-0000-4000-8000-000000000002';
const step = (position: number, slug = 'recorrido-ficticio') =>
  ({ type: 'STEP', kind: 'TOUR', slug, version: 1, position }) as const;

const applied = (events: SyncEvent[]): SyncResult[] =>
  events.map((event) => ({ id: event.id, status: 'APPLIED', reason: null, previous: null }));

beforeEach(() => fs.reset());

describe('cola de progreso', () => {
  it('guarda cada evento con identificador, fecha y su paso', () => {
    const at = new Date('2026-12-21T10:00:00Z');
    const event = enqueueProgress(ANA, step(2), at);
    const done = enqueueProgress(ANA, {
      type: 'COMPLETE',
      kind: 'TOUR',
      slug: 'recorrido-ficticio',
      version: 1,
    });

    expect(event).toEqual({
      id: expect.stringMatching(/^[0-9a-f-]{36}$/) as unknown,
      type: 'STEP',
      kind: 'TOUR',
      slug: 'recorrido-ficticio',
      version: 1,
      position: 2,
      occurred_at: '2026-12-21T10:00:00.000Z',
    });
    expect(done.position).toBeNull();
    expect(done.id).not.toBe(event.id);
    expect(readJson<{ pending: SyncEvent[] }>(`sync/${ANA}.json`)?.pending).toEqual([event, done]);
    expect(queueStatus(ANA)).toEqual({ pending: 2, rejected: [], lastSyncAt: null });
    expect(queueStatus(LUIS).pending).toBe(0);
  });

  it('rechaza identificadores de usuario que no son un nombre de archivo seguro', () => {
    expect(() => enqueueProgress('../otro', step(0))).toThrow();
  });

  it('da el último paso pendiente de una actividad y si se completó', () => {
    enqueueProgress(ANA, step(3), new Date('2026-12-21T10:00:00Z'));
    enqueueProgress(ANA, step(1), new Date('2026-12-21T10:05:00Z'));
    enqueueProgress(ANA, { ...step(7), version: 2 }, new Date('2026-12-21T10:06:00Z'));
    enqueueProgress(ANA, step(0, 'otra'), new Date('2026-12-21T10:07:00Z'));

    expect(pendingActivityProgress(ANA, 'TOUR', 'recorrido-ficticio', 1)).toEqual({
      position: 1,
      completed: false,
    });
    enqueueProgress(ANA, { type: 'COMPLETE', kind: 'TOUR', slug: 'otra', version: 1 });
    expect(pendingActivityProgress(ANA, 'TOUR', 'otra', 1)).toEqual({
      position: 0,
      completed: true,
    });
    expect(pendingActivityProgress(ANA, 'LESSON', 'otra', 1)).toEqual({
      position: null,
      completed: false,
    });
  });
});

describe('envío de la cola', () => {
  it('envía en lotes del tamaño máximo, en orden, y vacía la cola', async () => {
    const events = Array.from({ length: SYNC_BATCH_SIZE + 5 }, (_, index) =>
      enqueueProgress(ANA, step(index % 10)),
    );
    const send = jest.fn<ReturnType<SendBatch>, Parameters<SendBatch>>((batch) =>
      Promise.resolve(applied(batch)),
    );

    const result = await flushQueue(ANA, send);

    expect(send.mock.calls.map(([batch]) => batch.length)).toEqual([SYNC_BATCH_SIZE, 5]);
    expect(send.mock.calls.flatMap(([batch]) => batch)).toEqual(events);
    expect(result).toEqual({ applied: 205, duplicate: 0, rejected: 0, remaining: 0, error: null });
    expect(queueStatus(ANA)).toMatchObject({
      pending: 0,
      lastSyncAt: expect.any(String) as unknown,
    });
  });

  it('recuerda los rechazos con su motivo, también los de una respuesta perdida', async () => {
    const [stale, repeated, again, lost] = [0, 1, 2, 3].map((position) =>
      enqueueProgress(ANA, step(position)),
    ) as [SyncEvent, SyncEvent, SyncEvent, SyncEvent];
    const send: SendBatch = () =>
      Promise.resolve([
        { id: stale.id, status: 'REJECTED', reason: 'stale_version', previous: null },
        { id: repeated.id, status: 'DUPLICATE', reason: null, previous: 'APPLIED' },
        { id: again.id, status: 'DUPLICATE', reason: 'not_published', previous: 'REJECTED' },
        { id: lost.id, status: 'DUPLICATE', reason: null, previous: null },
      ]);

    const result = await flushQueue(ANA, send);

    expect(result).toMatchObject({ applied: 0, duplicate: 2, rejected: 2, remaining: 0 });
    expect(queueStatus(ANA).rejected.map(({ event, reason }) => [event.id, reason])).toEqual([
      [stale.id, 'stale_version'],
      [again.id, 'not_published'],
    ]);
  });

  it('sin red conserva todo y devuelve el error', async () => {
    enqueueProgress(ANA, step(0));
    enqueueProgress(ANA, step(1));
    const error = networkError(new TypeError('Network request failed'));

    const result = await flushQueue(ANA, () => Promise.reject(error));

    expect(result).toEqual({ applied: 0, duplicate: 0, rejected: 0, remaining: 2, error });
    expect(queueStatus(ANA)).toEqual({ pending: 2, rejected: [], lastSyncAt: null });
  });

  it('si el servidor no acepta un lote, lo envía de uno en uno y aparta solo el inválido', async () => {
    const good = enqueueProgress(ANA, step(0));
    const bad = enqueueProgress(ANA, step(1));
    const send = jest.fn<ReturnType<SendBatch>, Parameters<SendBatch>>((batch) =>
      batch.some((event) => event.id === bad.id)
        ? Promise.reject(new ApiError(400, 'validation_error', 'Datos no válidos'))
        : Promise.resolve(applied(batch)),
    );

    const result = await flushQueue(ANA, send);

    expect(send.mock.calls.map(([batch]) => batch.map((event) => event.id))).toEqual([
      [good.id, bad.id],
      [good.id],
      [bad.id],
    ]);
    expect(result).toMatchObject({ applied: 1, rejected: 1, remaining: 0, error: null });
    expect(queueStatus(ANA).rejected[0]).toMatchObject({ event: bad, reason: 'invalid' });
  });

  it('no insiste si la respuesta no trae ninguno de los eventos enviados', async () => {
    enqueueProgress(ANA, step(0));
    const send = jest.fn<ReturnType<SendBatch>, Parameters<SendBatch>>(() => Promise.resolve([]));

    const result = await flushQueue(ANA, send);

    expect(send).toHaveBeenCalledTimes(1);
    expect(result.remaining).toBe(1);
    expect(result.error).toBeInstanceOf(Error);
  });

  it('comparte el envío en curso y manda en él lo que se guarde entretanto', async () => {
    const first = enqueueProgress(ANA, step(0));
    let release: (() => void) | undefined;
    const send = jest.fn<ReturnType<SendBatch>, Parameters<SendBatch>>(
      (batch) =>
        new Promise((resolve) => {
          release = () => resolve(applied(batch));
        }),
    );

    const flight = flushQueue(ANA, send);
    expect(flushQueue(ANA, send)).toBe(flight);
    const second = enqueueProgress(ANA, step(1));
    release?.();
    await new Promise((resolve) => setTimeout(resolve, 0));
    release?.();
    const result = await flight;

    expect(send.mock.calls.map(([batch]) => batch.map((event) => event.id))).toEqual([
      [first.id],
      [second.id],
    ]);
    expect(result.applied).toBe(2);
  });

  it('cada usuario envía solo su cola', async () => {
    enqueueProgress(ANA, step(0));
    const luis = enqueueProgress(LUIS, step(4));
    const send = jest.fn<ReturnType<SendBatch>, Parameters<SendBatch>>((batch) =>
      Promise.resolve(applied(batch)),
    );

    await flushQueue(LUIS, send);

    expect(send.mock.calls).toEqual([[[luis]]]);
    expect(queueStatus(ANA).pending).toBe(1);
  });

  it('recuerda solo los últimos rechazos', async () => {
    for (let index = 0; index < REJECTED_KEEP + 3; index += 1) enqueueProgress(ANA, step(index));
    const send: SendBatch = (batch) =>
      Promise.resolve(
        batch.map((event) => ({
          id: event.id,
          status: 'REJECTED' as const,
          reason: 'too_old' as const,
          previous: null,
        })),
      );

    await flushQueue(ANA, send);

    const { rejected } = queueStatus(ANA);
    expect(rejected).toHaveLength(REJECTED_KEEP);
    expect(rejected.at(-1)?.event.position).toBe(REJECTED_KEEP + 2);
  });
});
