import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';

import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Spinner } from '../../components/ui/Spinner';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { useT } from '../../i18n';
import { describeError } from '../../utils/errors';
import { type SimulatedOutcome, useCompleteSimulated, useSimulatedSession } from './api';
import { billingPaths } from './paths';

/**
 * Página de pago del proveedor SIMULADO (/billing/simulated/:id; ADR 0049): solo existe en
 * desarrollo y pruebas. No cobra nada ni pide datos de pago: elige el resultado a probar.
 */
export function SimulatedCheckoutPage() {
  const t = useT();
  useDocumentTitle(t('billing.simulated.title'));
  const navigate = useNavigate();
  const { sessionId = '' } = useParams();
  const session = useSimulatedSession(sessionId);
  const complete = useCompleteSimulated(sessionId);
  const [declined, setDeclined] = useState(false);

  function finish(outcome: SimulatedOutcome) {
    complete.mutate(outcome, {
      onSuccess: () => {
        if (outcome === 'paid') void navigate(`${billingPaths.subscription}?pago=ok`);
        else if (outcome === 'canceled') void navigate(`${billingPaths.plans}?pago=cancelado`);
        else setDeclined(true);
      },
    });
  }

  const data = session.data;
  return (
    <section className="mx-auto w-full max-w-xl space-y-6 px-4 py-10">
      <h1 className="text-3xl font-bold tracking-tight">{t('billing.simulated.title')}</h1>
      <Alert tone="info">{t('billing.simulated.banner')}</Alert>
      {session.isPending ? <Spinner label={t('common.loading')} /> : null}
      {session.isError ? (
        <Alert tone="error">
          {t('billing.simulated.loadError')} {describeError(session.error, t)}
        </Alert>
      ) : null}
      {data ? (
        <div className="space-y-4 rounded-2xl border border-border p-5">
          <p className="font-semibold">
            {t('billing.simulated.plan', { plan: t(`billing.plans.${data.plan}`) })}
          </p>
          <p className="text-sm text-fg-muted">{t('billing.simulated.amount')}</p>
          {declined ? <Alert tone="error">{t('billing.simulated.declinedResult')}</Alert> : null}
          {data.status === 'OPEN' && !declined ? (
            <div className="flex flex-wrap gap-2">
              <Button disabled={complete.isPending} onClick={() => finish('paid')}>
                {t('billing.simulated.paid')}
              </Button>
              <Button
                variant="secondary"
                disabled={complete.isPending}
                onClick={() => finish('declined')}
              >
                {t('billing.simulated.declined')}
              </Button>
              <Button
                variant="ghost"
                disabled={complete.isPending}
                onClick={() => finish('canceled')}
              >
                {t('billing.simulated.cancel')}
              </Button>
            </div>
          ) : null}
          {data.status !== 'OPEN' && !declined ? (
            <Alert tone="info">{t('billing.simulated.closed')}</Alert>
          ) : null}
          {complete.isError ? <Alert tone="error">{describeError(complete.error, t)}</Alert> : null}
          <Link
            to={billingPaths.plans}
            className="text-sm font-semibold text-brand hover:underline"
          >
            {t('billing.simulated.backToPlans')}
          </Link>
        </div>
      ) : null}
    </section>
  );
}
