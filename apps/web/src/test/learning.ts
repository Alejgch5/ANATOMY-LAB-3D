/**
 * Datos FICTICIOS de aprendizaje para las pruebas del frontend: actividades, pasos, progreso,
 * glosario y bibliografía con la forma exacta del contrato OpenAPI. No son anatomía real ni un
 * protocolo de disección validado.
 */
import type {
  ActivityProgress,
  AnatomicalAsset,
  CitedSource,
  CitedSourceDetail,
  GlossaryTerm,
  LearningCitation,
  LearningItemDetail,
  LearningItemSummary,
  LearningKind,
  LearningStep,
  LessonImage,
  ProgressDashboard,
  StructureProgress,
  ClinicalCaseQuestion,
} from '@anatomy-lab/api-client';

import { fictitious } from './anatomy';
import { ASSET_ID, IDS } from './viewer';

export const SLUGS: Record<LearningKind, string> = {
  LESSON: 'ficticio-leccion-brazo',
  TOUR: 'ficticio-recorrido-nervio',
  DISSECTION: 'ficticio-diseccion-brazo',
  CASE: 'ficticio-caso-nervio',
};

export const ITEM_IDS: Record<LearningKind, string> = {
  LESSON: '30000000-0000-4000-8000-000000000001',
  TOUR: '30000000-0000-4000-8000-000000000002',
  DISSECTION: '30000000-0000-4000-8000-000000000003',
  CASE: '30000000-0000-4000-8000-000000000004',
};

const TITLES: Record<LearningKind, { es: string; en: string }> = {
  LESSON: fictitious('Lección de ejemplo del brazo', 'Example arm lesson'),
  TOUR: fictitious('Recorrido de ejemplo del nervio', 'Example nerve tour'),
  DISSECTION: fictitious('Disección de ejemplo del brazo', 'Example arm dissection'),
  CASE: fictitious('Caso de ejemplo del nervio', 'Example nerve case'),
};

export const SOURCE_ID = '40000000-0000-4000-8000-000000000001';
export const IMAGE_ID = '50000000-0000-4000-8000-000000000001';

const reference = (id: string, es: string, en: string) => ({
  id,
  code: `FIC-${id.slice(-2)}`,
  name: fictitious(es, en),
});

/** Estructuras del modelo de prueba del visor (test/viewer.tsx). */
export const REFS = {
  skin: reference(IDS.skin, 'Piel de ejemplo', 'Example skin'),
  muscle: reference(IDS.muscle, 'Músculo de ejemplo', 'Example muscle'),
  bone: reference(IDS.bone, 'Hueso de ejemplo A', 'Example bone A'),
  nerve: reference(IDS.nerve, 'Nervio de ejemplo', 'Example nerve'),
};

export const lessonImage: LessonImage = {
  id: IMAGE_ID,
  title: '[FICTICIO] Esquema de ejemplo del brazo',
  alt_text: fictitious('Esquema de rectángulos de colores', 'Diagram of coloured rectangles'),
  caption: fictitious('Pie de la imagen de prueba.', 'Test image caption.'),
  files: [
    {
      lod: 'HIGH',
      format: 'PNG',
      url: '/dev-assets/ficticio/brazo/v1/esquema-anterior.png',
      size_bytes: 2048,
    },
  ],
  attribution: {
    license: '[FICTICIO] Licencia de prueba',
    license_url: '',
    attribution: '[FICTICIO] Imagen de prueba sin valor anatómico.',
  },
  is_fictitious: true,
};

/** La misma imagen, como la sirve la biblioteca (activo aprobado de tipo IMAGE). */
export const imageAsset: AnatomicalAsset = {
  id: IMAGE_ID,
  title: lessonImage.title,
  type: 'IMAGE',
  alt_text: lessonImage.alt_text,
  caption: lessonImage.caption,
  region: 'arm',
  layer: null,
  version: '1.0.0',
  files: [
    {
      lod: 'HIGH',
      format: 'PNG',
      url: '/dev-assets/ficticio/brazo/v1/esquema-anterior.png',
      size_bytes: 2048,
      checksum_sha256: '',
      compression: '',
    },
  ],
  provenance: {
    code: 'PRV-FIC',
    license: '[FICTICIO] Licencia de prueba',
    license_url: '',
    attribution: '[FICTICIO] Imagen de prueba sin valor anatómico.',
  },
  is_fictitious: true,
};

const STEPS: Record<LearningKind, () => LearningStep[]> = {
  LESSON: () => [
    {
      title: fictitious('Introducción', 'Introduction'),
      body: fictitious(
        'Primer párrafo de prueba.\n\nSegundo párrafo de prueba.',
        'First test paragraph.\n\nSecond test paragraph.',
      ),
      scene: { view: 'ANTERIOR', focus: [IDS.muscle], select: [IDS.muscle] },
      image: null,
    },
    {
      title: fictitious('Capas', 'Layers'),
      body: fictitious('Se oculta la piel de ejemplo.', 'The example skin is hidden.'),
      scene: { hide: [IDS.skin], labels: 'selection' },
      image: lessonImage,
    },
    {
      title: fictitious('Resumen', 'Summary'),
      body: fictitious('Fin de la lección de prueba.', 'End of the test lesson.'),
      scene: null,
      image: null,
    },
  ],
  TOUR: () => [
    {
      title: { es: '', en: '' },
      body: fictitious('Primera parada.', 'First stop.'),
      scene: { select: [IDS.nerve], focus: [IDS.nerve] },
      structure: REFS.nerve,
    },
    {
      title: fictitious('Destino', 'Target'),
      body: fictitious('Segunda parada.', 'Second stop.'),
      scene: { select: [IDS.muscle], focus: [IDS.muscle] },
      structure: REFS.muscle,
    },
  ],
  DISSECTION: () => [
    {
      title: fictitious('Retirar la piel', 'Remove the skin'),
      body: fictitious('Paso de prueba: NO es un protocolo validado.'),
      scene: { hide: [IDS.skin] },
      remove: [REFS.skin],
      identify: [REFS.muscle],
    },
    {
      title: fictitious('Retirar el músculo', 'Remove the muscle'),
      body: fictitious('Segundo paso de prueba.'),
      scene: { hide: [IDS.skin, IDS.muscle] },
      remove: [REFS.muscle],
      identify: [REFS.bone, REFS.nerve],
    },
  ],
  // Un caso clínico no tiene pasos: sus preguntas van aparte (CASE_QUESTIONS).
  CASE: () => [],
};

export function makeLearningItem(
  kind: LearningKind = 'LESSON',
  overrides: Partial<LearningItemSummary> = {},
): LearningItemSummary {
  return {
    id: ITEM_IDS[kind],
    kind,
    slug: SLUGS[kind],
    version: 1,
    title: TITLES[kind],
    summary: fictitious('Actividad de prueba sin valor anatómico.', 'Test activity.'),
    level: 'INTRODUCTORY',
    estimated_minutes: 10,
    region: { code: 'arm', name: { es: 'Brazo', en: 'Arm' } },
    asset: { id: ASSET_ID, title: '[FICTICIO] Modelo de prueba' },
    structures: [REFS.muscle],
    step_count: kind === 'CASE' ? CASE_QUESTIONS.length : STEPS[kind]().length,
    is_fictitious: true,
    academic_review: { status: 'NOT_APPLICABLE', reviewed_at: null },
    published_at: '2026-12-01T10:00:00Z',
    access: 'FREE',
    locked: false,
    ...overrides,
  };
}

/** Preguntas públicas de un caso clínico FICTICIO (sin respuestas, como las da la API). */
export const CASE_QUESTIONS: ClinicalCaseQuestion[] = [
  {
    prompt: fictitious('¿Qué estructura está lesionada?', 'Which structure is injured?'),
    options: [
      { id: 'a', text: fictitious('El nervio de ejemplo', 'The example nerve') },
      { id: 'b', text: fictitious('El hueso de ejemplo', 'The example bone') },
      { id: 'c', text: fictitious('La piel de ejemplo', 'The example skin') },
    ],
    structure: REFS.nerve,
  },
  {
    prompt: fictitious('¿Qué prueba pedirías?', 'Which test would you order?'),
    options: [
      { id: 'a', text: fictitious('Prueba A', 'Test A') },
      { id: 'b', text: fictitious('Prueba B', 'Test B') },
      { id: 'c', text: fictitious('Prueba C', 'Test C') },
    ],
    structure: null,
  },
];

export const citation: LearningCitation = {
  id: SOURCE_ID,
  type: 'BOOK',
  citation: '[FICTICIO] Manual de anatomía de prueba. Editorial ficticia; 2026.',
  title: '[FICTICIO] Manual de anatomía de prueba',
  authors: '[FICTICIO] Autoría de prueba',
  year: 2026,
  doi: '',
  pmid: '',
  isbn: '',
  url: '',
  is_fictitious: true,
  locator: 'p. 12',
};

export function makeLearningDetail(
  kind: LearningKind = 'LESSON',
  overrides: Partial<LearningItemDetail> = {},
): LearningItemDetail {
  return {
    ...makeLearningItem(kind),
    objectives:
      kind === 'LESSON'
        ? {
            es: ['[FICTICIO] Objetivo de prueba uno', '[FICTICIO] Objetivo de prueba dos'],
            en: ['[FICTITIOUS] Test objective one', '[FICTITIOUS] Test objective two'],
          }
        : null,
    presentation:
      kind === 'CASE'
        ? fictitious('Paciente inventado con debilidad.', 'Made-up patient with weakness.')
        : null,
    questions: kind === 'CASE' ? CASE_QUESTIONS : [],
    steps: STEPS[kind](),
    citations: [citation],
    ...overrides,
  };
}

export function makeProgress(
  item: LearningItemSummary | null,
  overrides: Partial<ActivityProgress> = {},
): ActivityProgress {
  return {
    item,
    status: 'IN_PROGRESS',
    position: 1,
    completed_steps: [0, 1],
    step_count: item?.step_count ?? null,
    completion_count: 0,
    item_version: 1,
    outdated: false,
    started_at: '2026-12-02T10:00:00Z',
    completed_at: null,
    last_activity_at: '2026-12-03T10:00:00Z',
    ...overrides,
  };
}

export function notStarted(item: LearningItemSummary): ActivityProgress {
  return makeProgress(item, {
    status: 'NOT_STARTED',
    position: 0,
    completed_steps: [],
    item_version: null,
    started_at: null,
    last_activity_at: null,
  });
}

export function completed(item: LearningItemSummary): ActivityProgress {
  return makeProgress(item, {
    status: 'COMPLETED',
    completion_count: 1,
    completed_at: '2026-12-04T10:00:00Z',
    last_activity_at: '2026-12-04T10:00:00Z',
  });
}

export function makeDashboard(overrides: Partial<ProgressDashboard> = {}): ProgressDashboard {
  const none = { available: 1, in_progress: 0, completed: 0 };
  return {
    continue: [],
    totals: { LESSON: none, TOUR: none, DISSECTION: none },
    structures: { seen: 0, studied: 0, mastered: 0 },
    recent: [],
    recommendations: [],
    ...overrides,
  };
}

export function makeStructureProgress(
  structure: (typeof REFS)[keyof typeof REFS],
  overrides: Partial<StructureProgress> = {},
): StructureProgress {
  return {
    structure,
    level: 'SEEN',
    times_studied: 0,
    first_seen_at: '2026-12-02T10:00:00Z',
    last_seen_at: '2026-12-03T10:00:00Z',
    studied_at: null,
    times_assessed: 0,
    times_correct: 0,
    correct_streak: 0,
    last_assessed_at: null,
    mastered_at: null,
    ...overrides,
  };
}

export function makeTerm(text: string, overrides: Partial<GlossaryTerm> = {}): GlossaryTerm {
  return {
    text,
    language: 'es',
    type: 'PREFERRED',
    structure: REFS.muscle,
    is_fictitious: true,
    ...overrides,
  };
}

export function makeCitedSource(overrides: Partial<CitedSource> = {}): CitedSource {
  return {
    id: citation.id,
    type: 'BOOK',
    citation: citation.citation,
    title: citation.title,
    authors: citation.authors,
    year: citation.year,
    doi: '',
    pmid: '',
    isbn: '',
    url: '',
    is_fictitious: true,
    structure_count: 12,
    relationship_count: 1,
    activity_count: 4,
    ...overrides,
  };
}

export function makeCitedSourceDetail(): CitedSourceDetail {
  return {
    ...makeCitedSource(),
    cited_by: {
      structures: [REFS.muscle],
      activities: [{ kind: 'LESSON', slug: SLUGS.LESSON, title: TITLES.LESSON }],
    },
  };
}
