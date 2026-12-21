import { ApiError } from '@anatomy-lab/api-client';
import { QueryClient } from '@tanstack/react-query';

/** No se reintentan los errores del cliente (4xx): repetirlos no cambia el resultado. */
export function shouldRetry(failureCount: number, error: unknown): boolean {
  if (error instanceof ApiError && error.status >= 400 && error.status < 500) return false;
  return failureCount < 2;
}

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: shouldRetry, staleTime: 5 * 60_000, gcTime: 30 * 60_000 },
    mutations: { retry: false },
  },
});
