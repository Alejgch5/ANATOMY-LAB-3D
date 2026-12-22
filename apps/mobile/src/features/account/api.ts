import type { MyPlan } from '@anatomy-lab/api-client';
import { useQuery } from '@tanstack/react-query';

import { apiClient } from '../../services/apiClient';
import { unwrap } from '../../services/http';
import { useSessionStore } from '../../stores/session';

export const planKeys = { me: ['billing', 'me'] as const };

/**
 * Mi plan (Fase 9): la app solo lo muestra. No vende suscripciones ni enlaza con una compra
 * (ADR 0049: las compras dentro de las apps de las tiendas quedan para una decisión aparte).
 */
export function useMyPlan() {
  const authenticated = useSessionStore((state) => state.status === 'authenticated');
  return useQuery<MyPlan>({
    queryKey: planKeys.me,
    queryFn: () => unwrap(apiClient.GET('/api/v1/billing/me/')),
    enabled: authenticated,
  });
}
