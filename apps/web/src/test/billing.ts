/**
 * Datos FICTICIOS de los planes y las suscripciones para las pruebas del frontend (Fase 9).
 */
import type { BillingPlans, CheckoutSession, MyPlan } from '@anatomy-lab/api-client';

export const SESSION_ID = '61000000-0000-4000-8000-000000000001';

const FREE_FEATURES = [
  'FUNDAMENTAL_CONTENT',
  'BASIC_3D',
  'CARDS',
  'SEARCH',
  'QUIZZES',
  'BASIC_PROGRESS',
] as const;
const PLUS_FEATURES = [
  'ADVANCED_DISSECTION',
  'ADVANCED_TOOLS',
  'COMPLEMENTARY_CONTENT',
  'EXTENDED_CLINICAL_CASES',
  'EXTENDED_TUTOR',
  'EXTENDED_OFFLINE',
  'ADVANCED_STATISTICS',
] as const;
const COMING_SOON = new Set([
  'ADVANCED_DISSECTION',
  'ADVANCED_TOOLS',
  'EXTENDED_TUTOR',
  'EXTENDED_OFFLINE',
]);

export function makePlans(purchasable = true): BillingPlans {
  return {
    billing: {
      enabled: purchasable,
      provider: purchasable ? 'simulated' : '',
      simulated: purchasable,
    },
    plans: [
      {
        code: 'FREE',
        audience: 'INDIVIDUAL',
        self_service: true,
        purchasable: false,
        price: null,
        features: FREE_FEATURES.map((code) => ({ code, available: true })),
      },
      {
        code: 'PLUS',
        audience: 'INDIVIDUAL',
        self_service: true,
        purchasable,
        price: null,
        features: PLUS_FEATURES.map((code) => ({ code, available: !COMING_SOON.has(code) })),
      },
      {
        code: 'INSTITUTION',
        audience: 'INSTITUTION',
        self_service: false,
        purchasable: false,
        price: null,
        features: [
          { code: 'TEACHER_PANEL', available: true },
          { code: 'COURSES', available: true },
          { code: 'REPORTS', available: true },
        ],
      },
    ],
  };
}

export function makeMyPlan(overrides: Partial<MyPlan> = {}): MyPlan {
  return {
    plan: 'FREE',
    source: 'NONE',
    features: [...FREE_FEATURES],
    subscription: null,
    institutions: [],
    billing_available: true,
    ...overrides,
  };
}

/** Plus pagado con el proveedor simulado, que se renueva al final del periodo. */
export function makePlusPlan(overrides: Partial<MyPlan> = {}): MyPlan {
  return makeMyPlan({
    plan: 'PLUS',
    source: 'SUBSCRIPTION',
    features: [...FREE_FEATURES, ...PLUS_FEATURES],
    subscription: {
      plan: 'PLUS',
      provider: 'simulated',
      status: 'ACTIVE',
      current_period_end: '2027-01-21T10:00:00Z',
      access_until: '2027-01-21T10:00:00Z',
      cancel_at_period_end: false,
      created_at: '2026-12-22T10:00:00Z',
    },
    ...overrides,
  });
}

export function makeCheckoutSession(overrides: Partial<CheckoutSession> = {}): CheckoutSession {
  return {
    id: SESSION_ID,
    plan: 'PLUS',
    provider: 'simulated',
    status: 'OPEN',
    url: `http://localhost:5173/billing/simulated/${SESSION_ID}`,
    expires_at: '2026-12-22T11:00:00Z',
    ...overrides,
  };
}
