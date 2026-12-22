/**
 * Reglas de presentación del laboratorio de evaluación (ADR 0040) que comparten la web y la app
 * móvil: tipos de pregunta, plazos y puntuación.
 */
import type { AttemptItem, QuestionKind } from '@anatomy-lab/api-client';

export const QUESTION_KINDS: QuestionKind[] = [
  'SYSTEM',
  'REGION',
  'RELATION',
  'IDENTIFY_3D',
  'SPOTTER',
];

/** Preguntas que se contestan en el visor 3D. */
export const MODEL_KINDS: QuestionKind[] = ['IDENTIFY_3D', 'SPOTTER'];

/** «m:ss» de una cantidad de segundos (nunca negativa). */
export function formatClock(seconds: number): string {
  const safe = Math.max(0, Math.ceil(seconds));
  const minutes = Math.floor(safe / 60);
  return `${minutes}:${String(safe % 60).padStart(2, '0')}`;
}

/** Segundos que faltan hasta ``deadline`` (ISO) desde ``now`` (ms). */
export function secondsUntil(deadline: string, now: number): number {
  return (new Date(deadline).getTime() - now) / 1000;
}

/** Plazo de la estación de spotter, si tiene tiempo y ya se mostró. */
export function stationDeadline(item: AttemptItem): string | null {
  if (!item.station_seconds || !item.opened_at) return null;
  return new Date(new Date(item.opened_at).getTime() + item.station_seconds * 1000).toISOString();
}

/** Porcentaje con un decimal (0 si no hay preguntas). */
export function percent(correct: number, total: number): number {
  return total > 0 ? Math.round((1000 * correct) / total) / 10 : 0;
}
