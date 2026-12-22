import { describe, expect, it } from 'vitest';

import { formatClock, MODEL_KINDS, percent, secondsUntil, stationDeadline } from './assessments';

const item = (overrides: Record<string, unknown> = {}) =>
  ({ station_seconds: null, opened_at: null, ...overrides }) as never;

describe('laboratorio de evaluación', () => {
  it('formatea el tiempo restante como m:ss sin valores negativos', () => {
    expect(formatClock(0)).toBe('0:00');
    expect(formatClock(59.2)).toBe('1:00');
    expect(formatClock(605)).toBe('10:05');
    expect(formatClock(-3)).toBe('0:00');
  });

  it('calcula los segundos hasta un plazo', () => {
    expect(secondsUntil('2026-12-21T10:00:30Z', Date.parse('2026-12-21T10:00:00Z'))).toBe(30);
  });

  it('la estación de spotter vence al cabo de sus segundos desde que se mostró', () => {
    expect(stationDeadline(item())).toBeNull();
    expect(stationDeadline(item({ station_seconds: 45 }))).toBeNull();
    expect(
      stationDeadline(item({ station_seconds: 45, opened_at: '2026-12-21T10:00:00.000Z' })),
    ).toBe('2026-12-21T10:00:45.000Z');
  });

  it('puntúa con un decimal y distingue las preguntas del visor', () => {
    expect(percent(2, 3)).toBe(66.7);
    expect(percent(0, 0)).toBe(0);
    expect(MODEL_KINDS).toEqual(['IDENTIFY_3D', 'SPOTTER']);
  });
});
