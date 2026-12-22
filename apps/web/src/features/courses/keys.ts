/** Claves de caché. Todo lo de un curso cuelga de ['courses', id] para invalidarlo junto. */
export const courseKeys = {
  all: ['courses'] as const,
  mine: ['courses', 'mine'] as const,
  course: (id: string) => ['courses', 'course', id] as const,
  detail: (id: string) => ['courses', 'course', id, 'detail'] as const,
  progress: (id: string) => ['courses', 'course', id, 'progress'] as const,
  students: (id: string, group: string) => ['courses', 'course', id, 'students', group] as const,
  gradebook: (id: string, group: string) => ['courses', 'course', id, 'gradebook', group] as const,
  statistics: (id: string, group: string) =>
    ['courses', 'course', id, 'statistics', group] as const,
  institutionTeachers: (institutionId: string) =>
    ['institutions', institutionId, 'teachers'] as const,
};
