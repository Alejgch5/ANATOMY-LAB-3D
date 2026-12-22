import type { BillingPlans, CheckoutSession, MyPlan } from '@anatomy-lab/api-client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { apiClient } from '../../services/apiClient';
import { publicClient, unwrap } from '../../services/http';
import { useSession } from '../authentication/hooks';
import { billingPaths } from './paths';

export const billingKeys = {
  plans: ['billing', 'plans'] as const,
  me: ['billing', 'me'] as const,
  session: (id: string) => ['billing', 'simulated', id] as const,
};

/** Catálogo público de planes (sin precios: sección 13 del documento maestro). */
export function usePlans() {
  return useQuery<BillingPlans>({
    queryKey: billingKeys.plans,
    queryFn: () => unwrap(publicClient.GET('/api/v1/billing/plans/')),
  });
}

/** Mi plan: Free o Plus, de dónde viene y qué funciones tiene. */
export function useMyPlan() {
  const { isAuthenticated } = useSession();
  return useQuery<MyPlan>({
    queryKey: billingKeys.me,
    queryFn: () => unwrap(apiClient.GET('/api/v1/billing/me/')),
    enabled: isAuthenticated,
  });
}

/** Tras un cambio de plan cambian también las muestras Plus y las estadísticas. */
function refreshDependents(queryClient: ReturnType<typeof useQueryClient>) {
  void queryClient.invalidateQueries({ queryKey: ['learning'] });
  void queryClient.invalidateQueries({ queryKey: ['assessments'] });
}

function refreshAfterPlanChange(queryClient: ReturnType<typeof useQueryClient>) {
  void queryClient.invalidateQueries({ queryKey: billingKeys.me });
  refreshDependents(queryClient);
}

export function useCheckout() {
  return useMutation({
    mutationFn: () =>
      unwrap(apiClient.POST('/api/v1/billing/checkout/', { body: { plan: 'PLUS' } })),
  });
}

export function useSubscriptionActions() {
  const queryClient = useQueryClient();
  // La respuesta ya trae «Mi plan»: se guarda y solo se vuelve a pedir lo que depende de él.
  const store = (plan: MyPlan) => {
    queryClient.setQueryData(billingKeys.me, plan);
    refreshDependents(queryClient);
  };
  return {
    cancel: useMutation({
      mutationFn: () => unwrap(apiClient.POST('/api/v1/billing/subscription/cancel/')),
      onSuccess: store,
    }),
    resume: useMutation({
      mutationFn: () => unwrap(apiClient.POST('/api/v1/billing/subscription/resume/')),
      onSuccess: store,
    }),
  };
}

/** Pago del proveedor SIMULADO (solo desarrollo y pruebas; ADR 0049). */
export function useSimulatedSession(id: string) {
  return useQuery<CheckoutSession>({
    queryKey: billingKeys.session(id),
    queryFn: () =>
      unwrap(
        apiClient.GET('/api/v1/billing/simulated/checkout/{session_id}/', {
          params: { path: { session_id: id } },
        }),
      ),
    enabled: id !== '',
  });
}

export type SimulatedOutcome = 'paid' | 'declined' | 'canceled';

export function useCompleteSimulated(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (outcome: SimulatedOutcome) =>
      unwrap(
        apiClient.POST('/api/v1/billing/simulated/checkout/{session_id}/complete/', {
          params: { path: { session_id: id } },
          body: { outcome },
        }),
      ),
    onSuccess: (session: CheckoutSession) => {
      queryClient.setQueryData(billingKeys.session(id), session);
      refreshAfterPlanChange(queryClient);
    },
  });
}

/**
 * Adónde lleva un pago: el simulado es una página de esta web (ADR 0049); el de un proveedor
 * real, su página externa, solo si es http(s). Cualquier otra dirección se rechaza (null).
 */
export function checkoutTarget(
  session: Pick<CheckoutSession, 'id' | 'provider' | 'url'>,
): { internal: string } | { external: string } | null {
  if (session.provider === 'simulated') return { internal: billingPaths.simulated(session.id) };
  let target: URL;
  try {
    target = new URL(session.url, window.location.origin);
  } catch {
    return null;
  }
  if (target.origin === window.location.origin) {
    return { internal: `${target.pathname}${target.search}` };
  }
  return target.protocol === 'https:' || target.protocol === 'http:'
    ? { external: target.href }
    : null;
}
