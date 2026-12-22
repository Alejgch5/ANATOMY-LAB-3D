/**
 * Datos FICTICIOS del laboratorio de evaluación para las pruebas de la web y de la app (nada
 * es contenido anatómico real).
 */
import type {
  Assessment,
  AssessmentStatistics,
  Attempt,
  AttemptFeedback,
  AttemptItem,
} from '@anatomy-lab/api-client';

export const ATTEMPT_ID = 'b0000000-0000-4000-8000-0000000000b1';
export const MODEL_ID = 'a0000000-0000-4000-8000-0000000000aa';
export const STRUCTURE_ID = 'c0000000-0000-4000-8000-0000000000c1';
export const OTHER_ID = 'c0000000-0000-4000-8000-0000000000c2';

const text = (es: string, en = es) => ({ es, en });

export function makeAssessment(overrides: Partial<Assessment> = {}): Assessment {
  return {
    slug: 'spotter-ficticio',
    title: text('[FICTICIO] Spotter de ejemplo', '[FICTITIOUS] Example spotter'),
    description: text('[FICTICIO] Cuatro estaciones.'),
    mode: 'EXAM',
    kinds: ['SPOTTER'],
    system_codes: [],
    region_codes: [],
    asset: { id: MODEL_ID, title: '[FICTICIO] Modelo de ejemplo del brazo', version: '1.0.0' },
    question_count: 4,
    time_limit_minutes: 10,
    station_seconds: 45,
    passing_percent: 50,
    is_fictitious: true,
    ...overrides,
  };
}

export function makeFeedback(overrides: Partial<AttemptFeedback> = {}): AttemptFeedback {
  return {
    is_correct: true,
    correct_options: ['b'],
    structures: [{ id: STRUCTURE_ID, code: 'AL-000001', name: text('[FICTICIO] Hueso A') }],
    accepted_names: null,
    explanation: text('Según su ficha publicada, «[FICTICIO] Hueso A» pertenece a: Sistema óseo.'),
    sources: [
      {
        title: '[FICTICIO] Manual de ejemplo',
        citation: '',
        locator: 'p. 1',
        scope: '',
        url: 'https://example.com/manual-ficticio',
      },
    ],
    ...overrides,
  };
}

export function makeItem(overrides: Partial<AttemptItem> = {}): AttemptItem {
  return {
    position: 0,
    kind: 'SYSTEM',
    prompt: text(
      '¿A qué sistema pertenece «[FICTICIO] Hueso A»?',
      'Which system does “[FICTITIOUS] Bone A” belong to?',
    ),
    options: [
      { id: 'a', label: text('Sistema muscular') },
      { id: 'b', label: text('Sistema óseo') },
      { id: 'c', label: text('Sistema digestivo') },
      { id: 'd', label: text('Sistema linfático') },
    ],
    highlight: [],
    academic_status: 'PENDING',
    station_seconds: null,
    opened_at: null,
    answer: null,
    answered_at: null,
    feedback: null,
    ...overrides,
  };
}

export function makeAttempt(overrides: Partial<Attempt> = {}): Attempt {
  const items = overrides.items ?? [makeItem(), makeItem({ position: 1 })];
  return {
    id: ATTEMPT_ID,
    mode: 'PRACTICE',
    status: 'IN_PROGRESS',
    assessment: null,
    case: null,
    asset: null,
    settings: {
      kinds: ['SYSTEM'],
      system_codes: [],
      region_codes: [],
      question_count: items.length,
      time_limit_minutes: null,
      station_seconds: null,
      passing_percent: null,
    },
    question_count: items.length,
    answered_count: 0,
    correct_count: 0,
    score_percent: null,
    passing_percent: null,
    passed: null,
    started_at: '2026-12-20T10:00:00Z',
    deadline: null,
    finished_at: null,
    results_available_at: null,
    is_fictitious: true,
    items,
    ...overrides,
  };
}

export function makeStatistics(
  overrides: Partial<AssessmentStatistics> = {},
): AssessmentStatistics {
  return {
    attempts: { in_progress: 0, finished: 2, expired: 0 },
    answered: 10,
    correct: 7,
    accuracy_percent: 70,
    advanced_locked: false,
    by_kind: [
      { key: 'SYSTEM', answered: 6, correct: 5 },
      { key: 'SPOTTER', answered: 4, correct: 2 },
    ],
    by_system: [{ key: 'skeletal', name: text('Sistema óseo'), answered: 10, correct: 7 }],
    by_region: [{ key: 'arm', name: text('Brazo'), answered: 10, correct: 7 }],
    frequent_errors: [
      {
        structure: { id: STRUCTURE_ID, code: 'AL-000001', name: text('[FICTICIO] Hueso A') },
        errors: 2,
        last_error_at: '2026-12-19T10:00:00Z',
      },
    ],
    mastery: { seen: 4, studied: 1, mastered: 3 },
    recent: [],
    ...overrides,
  };
}
