/**
 * Datos FICTICIOS de la plataforma universitaria para las pruebas del frontend (Fase 8).
 */
import type {
  CourseDetail,
  CourseItem,
  CourseModule,
  CourseStatistics,
  CourseStudent,
  CourseSummary,
  Gradebook,
  Institution,
  InstitutionInvitation,
  InstitutionMember,
  InstitutionStatistics,
  MyProgressEntry,
} from '@anatomy-lab/api-client';

import { testUser } from './api';

export const INSTITUTION_ID = 'a1000000-0000-4000-8000-000000000001';
export const COURSE_ID = 'c1000000-0000-4000-8000-000000000001';
export const MODULE_ID = 'd1000000-0000-4000-8000-000000000001';
export const ACTIVITY_ITEM_ID = 'e1000000-0000-4000-8000-000000000001';
export const ASSESSMENT_ITEM_ID = 'e1000000-0000-4000-8000-000000000002';
export const GROUP_ID = 'f1000000-0000-4000-8000-000000000001';
export const TEACHER_ID = 'b1000000-0000-4000-8000-000000000001';
export const OTHER_TEACHER_ID = 'b1000000-0000-4000-8000-000000000002';
export const STUDENT_ID = testUser.id;
export const INVITATION_ID = '91000000-0000-4000-8000-000000000001';
export const COURSE_ATTEMPT_ID = '81000000-0000-4000-8000-000000000001';

const institutionRef = {
  id: INSTITUTION_ID,
  name: '[FICTICIO] Universidad de Ejemplo',
  is_fictitious: true,
};

export function makeInstitution(overrides: Partial<Institution> = {}): Institution {
  return {
    ...institutionRef,
    country: 'ES',
    website: 'https://example.com',
    email_domains: [],
    is_active: true,
    my_roles: ['STUDENT'],
    licensed: true,
    license: null,
    ...overrides,
  };
}

export function makeCourseSummary(overrides: Partial<CourseSummary> = {}): CourseSummary {
  return {
    id: COURSE_ID,
    title: '[FICTICIO] Anatomía del miembro superior',
    code: 'ANAT-101',
    term: '2026-2027',
    status: 'ACTIVE',
    institution: institutionRef,
    my_role: 'STUDENT',
    counts: { students: 12, teachers: 1, items: 2 },
    ...overrides,
  };
}

export function makeActivityItem(overrides: Partial<CourseItem> = {}): CourseItem {
  return {
    id: ACTIVITY_ITEM_ID,
    module: MODULE_ID,
    position: 0,
    kind: 'ACTIVITY',
    notes: '[FICTICIO] Leed la lección antes de la práctica.',
    available_from: null,
    due_at: '2099-01-10T10:00:00Z',
    max_attempts: null,
    results_visibility: 'IMMEDIATE',
    group_ids: [],
    is_open: true,
    activity: {
      kind: 'LESSON',
      slug: 'ficticio-leccion-brazo',
      title: { es: '[FICTICIO] Lección del brazo', en: '[FICTITIOUS] Arm lesson' },
      level: 'BASIC',
      estimated_minutes: 10,
      step_count: 3,
      is_fictitious: true,
    },
    assessment: null,
    ...overrides,
  };
}

export function makeAssessmentItem(overrides: Partial<CourseItem> = {}): CourseItem {
  return {
    id: ASSESSMENT_ITEM_ID,
    module: MODULE_ID,
    position: 1,
    kind: 'ASSESSMENT',
    notes: '',
    available_from: null,
    due_at: '2099-01-20T10:00:00Z',
    max_attempts: 2,
    results_visibility: 'IMMEDIATE',
    group_ids: [],
    is_open: true,
    activity: null,
    assessment: {
      id: '71000000-0000-4000-8000-000000000001',
      title: { es: '[FICTICIO] Control del brazo', en: '[FICTITIOUS] Arm quiz' },
      description: { es: '', en: '' },
      mode: 'EXAM',
      kinds: ['SYSTEM', 'REGION'],
      system_codes: [],
      region_codes: [],
      asset: null,
      question_count: 4,
      time_limit_minutes: null,
      station_seconds: null,
      passing_percent: 50,
    },
    ...overrides,
  };
}

export function makeModule(overrides: Partial<CourseModule> = {}): CourseModule {
  return {
    id: MODULE_ID,
    title: '[FICTICIO] Bloque 1: el brazo',
    description: '',
    position: 0,
    items: [makeActivityItem(), makeAssessmentItem()],
    ...overrides,
  };
}

export function makeCourseDetail(overrides: Partial<CourseDetail> = {}): CourseDetail {
  return {
    ...makeCourseSummary(),
    description: '[FICTICIO] Curso de ejemplo.',
    join_enabled: true,
    join_code: null,
    teachers: [{ id: TEACHER_ID, first_name: 'Diego', last_name: 'Ficticio' }],
    groups: [{ id: GROUP_ID, name: 'Grupo A', student_count: 1 }],
    my_group: GROUP_ID,
    can_teach: false,
    can_administer: false,
    licensed: true,
    modules: [makeModule()],
    ...overrides,
  };
}

/** El mismo curso visto por su docente. */
export function makeTeacherCourse(overrides: Partial<CourseDetail> = {}): CourseDetail {
  return makeCourseDetail({
    my_role: 'TEACHER',
    join_code: 'ANATEJEM',
    my_group: null,
    can_teach: true,
    ...overrides,
  });
}

export function makeProgress(): MyProgressEntry[] {
  return [
    { item: ACTIVITY_ITEM_ID, status: 'IN_PROGRESS', position: 1, step_count: 3, late: false },
    {
      item: ASSESSMENT_ITEM_ID,
      attempts: 1,
      max_attempts: 2,
      best_score: 75,
      passed: true,
      in_progress_attempt: null,
      results_hidden: false,
      results_available_at: null,
    },
  ];
}

export function makeStudent(overrides: Partial<CourseStudent> = {}): CourseStudent {
  return {
    user: {
      id: STUDENT_ID,
      first_name: 'Ana',
      last_name: 'Ficticia',
      email: 'estudiante.ficticia@example.com',
    },
    group: { id: GROUP_ID, name: 'Grupo A', student_count: 1 },
    joined_at: '2026-12-01T10:00:00Z',
    ...overrides,
  };
}

export function makeGradebook(): Gradebook {
  return {
    items: [
      {
        id: ACTIVITY_ITEM_ID,
        kind: 'ACTIVITY',
        module: MODULE_ID,
        title: { es: '[FICTICIO] Lección del brazo', en: '[FICTITIOUS] Arm lesson' },
        due_at: null,
        group_ids: [],
      },
      {
        id: ASSESSMENT_ITEM_ID,
        kind: 'ASSESSMENT',
        module: MODULE_ID,
        title: { es: '[FICTICIO] Control del brazo', en: '[FICTITIOUS] Arm quiz' },
        due_at: null,
        group_ids: [],
      },
    ],
    students: [
      {
        user: makeStudent().user,
        group: { id: GROUP_ID, name: 'Grupo A' },
        cells: [
          { status: 'COMPLETED', position: 2, step_count: 3, late: true },
          { attempts: 2, max_attempts: 2, best_score: 75, passed: true },
        ],
        done: 2,
        total: 2,
      },
    ],
  };
}

export function makeCourseStatistics(): CourseStatistics {
  return {
    students: 1,
    items: [
      {
        ...makeGradebook().items[1]!,
        students: 1,
        started: 1,
        completed: 1,
        average_score: 75,
        pass_rate: 100,
      },
    ],
    by_kind: [{ kind: 'SYSTEM', answered: 4, correct: 3 }],
    by_system: [
      {
        key: 'skeletal',
        name: { es: 'Sistema óseo', en: 'Skeletal system' },
        answered: 4,
        correct: 3,
      },
    ],
    by_region: [],
    frequent_errors: [
      {
        structure: {
          id: 'c0000000-0000-4000-8000-0000000000c1',
          code: 'ficticio-humero',
          name: { es: '[FICTICIO] Húmero', en: '[FICTITIOUS] Humerus' },
        },
        errors: 2,
      },
    ],
  };
}

export function makeInvitation(
  overrides: Partial<InstitutionInvitation> = {},
): InstitutionInvitation {
  return {
    id: INVITATION_ID,
    institution: institutionRef,
    email: testUser.email,
    role: 'TEACHER',
    status: 'PENDING',
    invited_by: { id: TEACHER_ID, first_name: 'Adela', last_name: 'Ficticia' },
    created_at: '2026-12-20T10:00:00Z',
    expires_at: '2027-01-03T10:00:00Z',
    ...overrides,
  };
}

export function makeMember(overrides: Partial<InstitutionMember> = {}): InstitutionMember {
  return {
    user: makeStudent().user,
    roles: ['STUDENT'],
    joined_at: '2026-12-01T10:00:00Z',
    ...overrides,
  };
}

export function makeInstitutionStatistics(): InstitutionStatistics {
  return {
    members: { STUDENT: 12, TEACHER: 2, INSTITUTION_ADMIN: 1 },
    courses: { DRAFT: 1, ACTIVE: 1, ARCHIVED: 0 },
    students_enrolled: 12,
    students_active: 9,
    active_days: 30,
    per_course: [
      {
        id: COURSE_ID,
        title: '[FICTICIO] Anatomía del miembro superior',
        status: 'ACTIVE',
        students: 12,
        teachers: 1,
        completion: 62.5,
        average_score: 71.2,
      },
    ],
  };
}
