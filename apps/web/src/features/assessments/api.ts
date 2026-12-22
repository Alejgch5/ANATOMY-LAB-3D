import type {
  Assessment,
  AssessmentStatistics,
  Attempt,
  AttemptAnswer,
  AttemptItem,
  AttemptSummary,
  StartAttemptRequest,
} from '@anatomy-lab/api-client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { apiClient } from '../../services/apiClient';
import { publicClient, unwrap } from '../../services/http';
import { useSession } from '../authentication/hooks';
import { courseKeys } from '../courses/keys';
import { progressKeys } from '../learning/api';

export const assessmentKeys = {
  all: ['assessments'] as const,
  published: ['assessments', 'published'] as const,
  attempts: ['assessments', 'attempts'] as const,
  attempt: (id: string) => ['assessments', 'attempt', id] as const,
  statistics: ['assessments', 'statistics'] as const,
};

/** Evaluaciones publicadas (públicas; el catálogo es pequeño). */
export function usePublishedAssessments() {
  return useQuery<Assessment[]>({
    queryKey: assessmentKeys.published,
    queryFn: async () => {
      const page = await unwrap(
        publicClient.GET('/api/v1/assessments/', { params: { query: { page_size: 100 } } }),
      );
      return page.results;
    },
  });
}

export function useStartAttempt() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: StartAttemptRequest) =>
      unwrap(apiClient.POST('/api/v1/assessments/attempts/', { body })),
    onSuccess: (attempt: Attempt) => {
      queryClient.setQueryData(assessmentKeys.attempt(attempt.id), attempt);
      void queryClient.invalidateQueries({ queryKey: assessmentKeys.attempts });
    },
  });
}

export function useAttempt(id: string) {
  const { isAuthenticated } = useSession();
  return useQuery<Attempt>({
    queryKey: assessmentKeys.attempt(id),
    queryFn: () =>
      unwrap(
        apiClient.GET('/api/v1/assessments/attempts/{attempt_id}/', {
          params: { path: { attempt_id: id } },
        }),
      ),
    enabled: isAuthenticated && id !== '',
  });
}

/** Sustituye una pregunta del intento en caché por la versión que devuelve la API. */
function withItem(attempt: Attempt, item: AttemptItem): Attempt {
  const answered = item.answered_at !== null;
  const before = attempt.items.find((entry) => entry.position === item.position);
  const firstAnswer = answered && before?.answered_at === null;
  const correct =
    attempt.correct_count === null
      ? null
      : attempt.correct_count +
        (item.feedback?.is_correct ? 1 : 0) -
        (before?.feedback?.is_correct ? 1 : 0);
  return {
    ...attempt,
    answered_count: attempt.answered_count + (firstAnswer ? 1 : 0),
    correct_count: correct,
    items: attempt.items.map((entry) => (entry.position === item.position ? item : entry)),
  };
}

/** Mostrar, contestar y terminar: cada acción actualiza el intento en caché. */
export function useAttemptActions(id: string) {
  const queryClient = useQueryClient();
  const key = assessmentKeys.attempt(id);
  const path = { attempt_id: id };
  const storeItem = (item: AttemptItem) => {
    const attempt = queryClient.getQueryData<Attempt>(key);
    if (attempt) queryClient.setQueryData(key, withItem(attempt, item));
  };
  const refreshAfter = () => {
    void queryClient.invalidateQueries({ queryKey: assessmentKeys.statistics });
    void queryClient.invalidateQueries({ queryKey: assessmentKeys.attempts });
    void queryClient.invalidateQueries({ queryKey: progressKeys.all });
    // Avance en los cursos: una evaluación del curso cuenta en él (ADR 0046).
    void queryClient.invalidateQueries({
      queryKey: courseKeys.all,
      predicate: (query) => query.queryKey[3] === 'progress',
    });
  };
  return {
    open: useMutation({
      mutationFn: (position: number) =>
        unwrap(
          apiClient.POST('/api/v1/assessments/attempts/{attempt_id}/items/{position}/open/', {
            params: { path: { ...path, position } },
          }),
        ),
      onSuccess: storeItem,
    }),
    answer: useMutation({
      mutationFn: ({ position, answer }: { position: number; answer: AttemptAnswer }) =>
        unwrap(
          apiClient.PUT('/api/v1/assessments/attempts/{attempt_id}/items/{position}/answer/', {
            params: { path: { ...path, position } },
            body: answer,
          }),
        ),
      onSuccess: (item: AttemptItem) => {
        storeItem(item);
        refreshAfter();
      },
    }),
    finish: useMutation({
      mutationFn: () =>
        unwrap(
          apiClient.POST('/api/v1/assessments/attempts/{attempt_id}/finish/', {
            params: { path },
          }),
        ),
      onSuccess: (attempt: Attempt) => {
        queryClient.setQueryData(key, attempt);
        refreshAfter();
      },
    }),
    /** Vuelve a pedir el intento (p. ej., cuando el plazo vence en el navegador). */
    reload: () => queryClient.invalidateQueries({ queryKey: key }),
  };
}

/** Historial de intentos del usuario (hasta 100, del más reciente al más antiguo). */
export function useAttempts() {
  const { isAuthenticated } = useSession();
  return useQuery<AttemptSummary[]>({
    queryKey: assessmentKeys.attempts,
    queryFn: async () => {
      const page = await unwrap(
        apiClient.GET('/api/v1/assessments/attempts/', {
          params: { query: { page_size: 100 } },
        }),
      );
      return page.results;
    },
    enabled: isAuthenticated,
  });
}

export function useAssessmentStatistics() {
  const { isAuthenticated } = useSession();
  return useQuery<AssessmentStatistics>({
    queryKey: assessmentKeys.statistics,
    queryFn: () => unwrap(apiClient.GET('/api/v1/assessments/statistics/')),
    enabled: isAuthenticated,
  });
}
