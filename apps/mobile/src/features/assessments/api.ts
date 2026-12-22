import type {
  Attempt,
  AttemptAnswer,
  AttemptItem,
  StartAttemptRequest,
} from '@anatomy-lab/api-client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { apiClient } from '../../services/apiClient';
import { publicClient, unwrap } from '../../services/http';
import { progressKeys } from '../progress/api';

export const assessmentKeys = {
  published: ['assessments', 'published'] as const,
  attempt: (id: string) => ['assessments', 'attempt', id] as const,
};

export function usePublishedAssessments() {
  return useQuery({
    queryKey: assessmentKeys.published,
    queryFn: async () =>
      (
        await unwrap(
          publicClient.GET('/api/v1/assessments/', { params: { query: { page_size: 100 } } }),
        )
      ).results,
  });
}

export function useStartAttempt() {
  return useMutation({
    mutationFn: (body: StartAttemptRequest) =>
      unwrap(apiClient.POST('/api/v1/assessments/attempts/', { body })),
  });
}

export function useAttempt(id: string) {
  return useQuery({
    queryKey: assessmentKeys.attempt(id),
    queryFn: () =>
      unwrap(
        apiClient.GET('/api/v1/assessments/attempts/{attempt_id}/', {
          params: { path: { attempt_id: id } },
        }),
      ),
  });
}

function withItem(attempt: Attempt, item: AttemptItem): Attempt {
  const items = attempt.items.map((entry) => (entry.position === item.position ? item : entry));
  return { ...attempt, items, answered_count: items.filter((entry) => entry.answer).length };
}

/** Abrir una estación, responder y terminar: el servidor corrige y fija los plazos (ADR 0040). */
export function useAttemptActions(id: string) {
  const queryClient = useQueryClient();
  const key = assessmentKeys.attempt(id);
  const path = { attempt_id: id };
  const storeItem = (item: AttemptItem) => {
    const attempt = queryClient.getQueryData<Attempt>(key);
    if (attempt) queryClient.setQueryData(key, withItem(attempt, item));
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
      onSuccess: storeItem,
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
        void queryClient.invalidateQueries({ queryKey: progressKeys.dashboard });
      },
    }),
    reload: () => queryClient.invalidateQueries({ queryKey: key }),
  };
}
