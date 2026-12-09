import { networkError, toApiError, type Health } from '@anatomy-lab/api-client';
import { useQuery } from '@tanstack/react-query';

import { publicClient } from '../../services/http';

export const healthQueryKey = ['system', 'health'] as const;

/**
 * GET /api/v1/health/. Un 503 también trae el informe (qué dependencia falla), así
 * que se devuelve como dato; solo se lanza error si la API no responde.
 */
export async function fetchHealth(): Promise<Health> {
  const { data, error, response } = await publicClient
    .GET('/api/v1/health/')
    .catch((cause: unknown) => {
      throw networkError(cause);
    });
  if (data) {
    return data;
  }
  if (response.status === 503 && error && typeof error === 'object' && 'checks' in error) {
    return error;
  }
  throw toApiError(response.status, error);
}

export function useHealth(options: { refetchInterval?: number } = {}) {
  return useQuery({
    queryKey: healthQueryKey,
    queryFn: fetchHealth,
    staleTime: 15_000,
    refetchInterval: options.refetchInterval,
    retry: false,
  });
}
