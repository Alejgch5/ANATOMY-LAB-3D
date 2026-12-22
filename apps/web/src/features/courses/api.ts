import type {
  Attempt,
  CourseDetail,
  CourseItemCreateRequest,
  CourseItemUpdateRequest,
  CourseStatistics,
  CourseStudent,
  CourseSummary,
  CourseWriteRequest,
  Gradebook,
  MyProgressEntry,
  UserRef,
} from '@anatomy-lab/api-client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { apiClient } from '../../services/apiClient';
import { unwrap } from '../../services/http';
import { assessmentKeys } from '../assessments/api';
import { useSession } from '../authentication/hooks';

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

const groupQuery = (group: string) => (group ? { group } : {});

/** Cursos en los que participo (como estudiante o docente). */
export function useMyCourses() {
  const { isAuthenticated } = useSession();
  return useQuery<CourseSummary[]>({
    queryKey: courseKeys.mine,
    queryFn: () => unwrap(apiClient.GET('/api/v1/courses/')),
    enabled: isAuthenticated,
  });
}

export function useCourse(id: string) {
  const { isAuthenticated } = useSession();
  return useQuery<CourseDetail>({
    queryKey: courseKeys.detail(id),
    queryFn: () =>
      unwrap(
        apiClient.GET('/api/v1/courses/{course_id}/', { params: { path: { course_id: id } } }),
      ),
    enabled: isAuthenticated && id !== '',
  });
}

export function useJoinCourse() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (code: string) =>
      unwrap(apiClient.POST('/api/v1/courses/join/', { body: { code } })),
    onSuccess: (course: CourseDetail) => {
      queryClient.setQueryData(courseKeys.detail(course.id), course);
      void queryClient.invalidateQueries({ queryKey: courseKeys.mine });
    },
  });
}

/** Mi progreso en los elementos del curso (solo estudiantes). */
export function useCourseProgress(id: string, enabled: boolean) {
  return useQuery<MyProgressEntry[]>({
    queryKey: courseKeys.progress(id),
    queryFn: () =>
      unwrap(
        apiClient.GET('/api/v1/courses/{course_id}/progress/', {
          params: { path: { course_id: id } },
        }),
      ),
    enabled: enabled && id !== '',
  });
}

export function useStartCourseAttempt(courseId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (itemId: string) =>
      unwrap(
        apiClient.POST('/api/v1/courses/{course_id}/items/{item_id}/attempts/', {
          params: { path: { course_id: courseId, item_id: itemId } },
        }),
      ),
    onSuccess: (attempt: Attempt) => {
      queryClient.setQueryData(assessmentKeys.attempt(attempt.id), attempt);
      void queryClient.invalidateQueries({ queryKey: courseKeys.progress(courseId) });
    },
  });
}

/**
 * Acciones del curso. Después de cada una se vuelve a pedir todo lo del curso (detalle,
 * estudiantes, calificaciones y estadísticas) y la lista de mis cursos.
 */
export function useCourseActions(courseId: string) {
  const queryClient = useQueryClient();
  const path = { course_id: courseId };
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: courseKeys.course(courseId) });
    void queryClient.invalidateQueries({ queryKey: courseKeys.mine });
  };
  // La respuesta ya trae el curso actualizado: se guarda y se vuelve a pedir solo lo demás.
  const store = (course: CourseDetail) => {
    queryClient.setQueryData(courseKeys.detail(courseId), course);
    void queryClient.invalidateQueries({
      queryKey: courseKeys.course(courseId),
      predicate: (query) => query.queryKey[3] !== 'detail',
    });
    void queryClient.invalidateQueries({ queryKey: courseKeys.mine });
  };
  return {
    update: useMutation({
      mutationFn: (body: Partial<CourseWriteRequest>) =>
        unwrap(apiClient.PATCH('/api/v1/courses/{course_id}/', { params: { path }, body })),
      onSuccess: store,
    }),
    regenerateCode: useMutation({
      mutationFn: () =>
        unwrap(apiClient.POST('/api/v1/courses/{course_id}/join-code/', { params: { path } })),
      onSuccess: store,
    }),
    leave: useMutation({
      mutationFn: () =>
        unwrap(apiClient.POST('/api/v1/courses/{course_id}/leave/', { params: { path } })),
      onSuccess: () => {
        queryClient.removeQueries({ queryKey: courseKeys.course(courseId) });
        void queryClient.invalidateQueries({ queryKey: courseKeys.mine });
      },
    }),
    createModule: useMutation({
      mutationFn: (body: { title: string; description?: string }) =>
        unwrap(apiClient.POST('/api/v1/courses/{course_id}/modules/', { params: { path }, body })),
      onSuccess: store,
    }),
    updateModule: useMutation({
      mutationFn: ({
        moduleId,
        ...body
      }: {
        moduleId: string;
        title?: string;
        description?: string;
        position?: number;
      }) =>
        unwrap(
          apiClient.PATCH('/api/v1/courses/{course_id}/modules/{module_id}/', {
            params: { path: { ...path, module_id: moduleId } },
            body,
          }),
        ),
      onSuccess: store,
    }),
    deleteModule: useMutation({
      mutationFn: (moduleId: string) =>
        unwrap(
          apiClient.DELETE('/api/v1/courses/{course_id}/modules/{module_id}/', {
            params: { path: { ...path, module_id: moduleId } },
          }),
        ),
      onSuccess: refresh,
    }),
    createItem: useMutation({
      mutationFn: (body: CourseItemCreateRequest) =>
        unwrap(apiClient.POST('/api/v1/courses/{course_id}/items/', { params: { path }, body })),
      onSuccess: refresh,
    }),
    updateItem: useMutation({
      mutationFn: ({ itemId, body }: { itemId: string; body: CourseItemUpdateRequest }) =>
        unwrap(
          apiClient.PATCH('/api/v1/courses/{course_id}/items/{item_id}/', {
            params: { path: { ...path, item_id: itemId } },
            body,
          }),
        ),
      onSuccess: refresh,
    }),
    deleteItem: useMutation({
      mutationFn: (itemId: string) =>
        unwrap(
          apiClient.DELETE('/api/v1/courses/{course_id}/items/{item_id}/', {
            params: { path: { ...path, item_id: itemId } },
          }),
        ),
      onSuccess: refresh,
    }),
    createGroup: useMutation({
      mutationFn: (name: string) =>
        unwrap(
          apiClient.POST('/api/v1/courses/{course_id}/groups/', {
            params: { path },
            body: { name },
          }),
        ),
      onSuccess: refresh,
    }),
    renameGroup: useMutation({
      mutationFn: ({ groupId, name }: { groupId: string; name: string }) =>
        unwrap(
          apiClient.PATCH('/api/v1/courses/{course_id}/groups/{group_id}/', {
            params: { path: { ...path, group_id: groupId } },
            body: { name },
          }),
        ),
      onSuccess: refresh,
    }),
    deleteGroup: useMutation({
      mutationFn: (groupId: string) =>
        unwrap(
          apiClient.DELETE('/api/v1/courses/{course_id}/groups/{group_id}/', {
            params: { path: { ...path, group_id: groupId } },
          }),
        ),
      onSuccess: refresh,
    }),
    setStudentGroup: useMutation({
      mutationFn: ({ userId, group }: { userId: string; group: string | null }) =>
        unwrap(
          apiClient.PATCH('/api/v1/courses/{course_id}/students/{user_id}/', {
            params: { path: { ...path, user_id: userId } },
            body: { group },
          }),
        ),
      onSuccess: refresh,
    }),
    removeStudent: useMutation({
      mutationFn: (userId: string) =>
        unwrap(
          apiClient.DELETE('/api/v1/courses/{course_id}/students/{user_id}/', {
            params: { path: { ...path, user_id: userId } },
          }),
        ),
      onSuccess: refresh,
    }),
    addTeacher: useMutation({
      mutationFn: (userId: string) =>
        unwrap(
          apiClient.POST('/api/v1/courses/{course_id}/teachers/', {
            params: { path },
            body: { user: userId },
          }),
        ),
      onSuccess: store,
    }),
    removeTeacher: useMutation({
      mutationFn: (userId: string) =>
        unwrap(
          apiClient.DELETE('/api/v1/courses/{course_id}/teachers/{user_id}/', {
            params: { path: { ...path, user_id: userId } },
          }),
        ),
      onSuccess: refresh,
    }),
  };
}

export function useCourseStudents(courseId: string, group: string) {
  return useQuery<CourseStudent[]>({
    queryKey: courseKeys.students(courseId, group),
    queryFn: () =>
      unwrap(
        apiClient.GET('/api/v1/courses/{course_id}/students/', {
          params: { path: { course_id: courseId }, query: groupQuery(group) },
        }),
      ),
  });
}

export function useGradebook(courseId: string, group: string) {
  return useQuery<Gradebook>({
    queryKey: courseKeys.gradebook(courseId, group),
    queryFn: () =>
      unwrap(
        apiClient.GET('/api/v1/courses/{course_id}/gradebook/', {
          params: { path: { course_id: courseId }, query: groupQuery(group) },
        }),
      ),
  });
}

/** Descarga el CSV de calificaciones (necesita el token: no basta con un enlace). */
export async function downloadGradebookCsv(courseId: string, group: string): Promise<void> {
  const blob = await unwrap(
    apiClient.GET('/api/v1/courses/{course_id}/gradebook.csv', {
      params: { path: { course_id: courseId }, query: groupQuery(group) },
      parseAs: 'blob',
    }),
  );
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `calificaciones-${courseId}.csv`;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export function useCourseStatistics(courseId: string, group: string) {
  return useQuery<CourseStatistics>({
    queryKey: courseKeys.statistics(courseId, group),
    queryFn: () =>
      unwrap(
        apiClient.GET('/api/v1/courses/{course_id}/statistics/', {
          params: { path: { course_id: courseId }, query: groupQuery(group) },
        }),
      ),
  });
}

/** Docentes de la institución, para añadirlos a un curso. */
export function useInstitutionTeachers(institutionId: string, enabled: boolean) {
  return useQuery<UserRef[]>({
    queryKey: courseKeys.institutionTeachers(institutionId),
    queryFn: () =>
      unwrap(
        apiClient.GET('/api/v1/institutions/{institution_id}/teachers/', {
          params: { path: { institution_id: institutionId } },
        }),
      ),
    enabled,
  });
}
