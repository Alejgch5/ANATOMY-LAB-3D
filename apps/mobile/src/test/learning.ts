/**
 * Actividad FICTICIA para las pruebas de la app: un recorrido de tres pasos sobre el modelo de
 * prueba (test/manifest.ts). No es anatomía real.
 */
import { fictitious } from '@anatomy-lab/anatomy-domain/testing';
import type { ActivityProgress, LearningItemDetail } from '@anatomy-lab/api-client';

import { ASSET_ID, MUSCLE_ID, NERVE_ID } from './manifest';

export const TOUR_SLUG = 'ficticio-recorrido-nervio';
export const MISSING_ID = '10000000-0000-4000-8000-000000000099';

const muscle = { id: MUSCLE_ID, code: 'FIC-001', name: fictitious('Músculo de ejemplo') };
const nerve = { id: NERVE_ID, code: 'FIC-003', name: fictitious('Nervio de ejemplo') };

export function makeTour(overrides: Partial<LearningItemDetail> = {}): LearningItemDetail {
  return {
    id: '30000000-0000-4000-8000-000000000002',
    kind: 'TOUR',
    slug: TOUR_SLUG,
    version: 1,
    title: fictitious('Recorrido de ejemplo del nervio', 'Example nerve tour'),
    summary: fictitious('Recorrido de prueba.', 'Test tour.'),
    level: 'INTRODUCTORY',
    estimated_minutes: 5,
    region: { code: 'arm', name: { es: 'Brazo', en: 'Arm' } },
    asset: { id: ASSET_ID, title: '[FICTICIO] Modelo de ejemplo' },
    structures: [nerve],
    step_count: 3,
    is_fictitious: true,
    academic_review: { status: 'NOT_APPLICABLE', reviewed_at: null },
    published_at: '2026-12-01T10:00:00Z',
    access: 'FREE',
    locked: false,
    objectives: null,
    presentation: null,
    questions: [],
    steps: [
      {
        title: fictitious('Origen del nervio', 'Origin of the nerve'),
        body: fictitious('Primer párrafo de prueba.\n\nSegundo párrafo.'),
        scene: { view: 'ANTERIOR', select: [NERVE_ID], focus: [NERVE_ID] },
        structure: nerve,
      },
      {
        title: { es: '', en: '' },
        body: fictitious('El nervio pasa junto al músculo.'),
        scene: { select: [MUSCLE_ID, MISSING_ID] },
        structure: muscle,
        identify: [muscle],
      },
      {
        title: fictitious('Final del recorrido', 'End of the tour'),
        body: fictitious('Último paso de prueba.'),
        scene: { view: 'POSTERIOR' },
      },
    ],
    citations: [],
    ...overrides,
  };
}

export function makeProgress(overrides: Partial<ActivityProgress> = {}): ActivityProgress {
  return {
    item: null,
    status: 'NOT_STARTED',
    position: 0,
    completed_steps: [],
    step_count: 3,
    completion_count: 0,
    item_version: null,
    outdated: false,
    started_at: null,
    completed_at: null,
    last_activity_at: null,
    ...overrides,
  };
}
