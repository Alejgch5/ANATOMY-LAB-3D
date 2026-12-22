import type { BillingPlan } from '@anatomy-lab/api-client';
import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';

import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { buttonClasses } from '../../components/ui/buttonStyles';
import { Spinner } from '../../components/ui/Spinner';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { useT } from '../../i18n';
import { describeError } from '../../utils/errors';
import { useSession } from '../authentication/hooks';
import { checkoutTarget, useCheckout, useMyPlan, usePlans } from './api';
import { billingPaths } from './paths';

function PlanAction({ plan, current }: { plan: BillingPlan; current: boolean }) {
  const t = useT();
  const navigate = useNavigate();
  const { isAuthenticated } = useSession();
  const checkout = useCheckout();
  const [invalid, setInvalid] = useState(false);

  if (current) {
    return <p className="text-sm font-semibold text-success">{t('billing.page.current')}</p>;
  }
  if (plan.code === 'FREE') {
    return isAuthenticated ? null : (
      <Link to="/register" className={buttonClasses('secondary')}>
        {t('billing.page.startFree')}
      </Link>
    );
  }
  if (plan.code === 'INSTITUTION') {
    return <p className="text-sm text-fg-muted">{t('billing.page.institutionContact')}</p>;
  }
  if (!plan.purchasable) {
    return <p className="text-sm text-fg-muted">{t('billing.page.unavailable')}</p>;
  }
  if (!isAuthenticated) {
    return (
      <Link
        to={`/login?next=${encodeURIComponent(billingPaths.plans)}`}
        className={buttonClasses()}
      >
        {t('billing.page.signInToSubscribe')}
      </Link>
    );
  }

  function start() {
    setInvalid(false);
    checkout.mutate(undefined, {
      onSuccess: (session) => {
        const target = checkoutTarget(session);
        if (target === null) setInvalid(true);
        else if ('internal' in target) void navigate(target.internal);
        else window.location.assign(target.external);
      },
    });
  }

  return (
    <div className="space-y-2">
      <Button disabled={checkout.isPending} onClick={start}>
        {checkout.isPending ? t('billing.page.subscribing') : t('billing.page.subscribe')}
      </Button>
      {checkout.isError ? <Alert tone="error">{describeError(checkout.error, t)}</Alert> : null}
      {invalid ? <Alert tone="error">{t('billing.page.unavailable')}</Alert> : null}
    </div>
  );
}

/** Planes (/plans): Free, Plus e Institution, sin precios (sección 13; ADR 0048 y 0049). */
export function PlansPage() {
  const t = useT();
  useDocumentTitle(t('billing.page.title'));
  const [params] = useSearchParams();
  const plans = usePlans();
  const myPlan = useMyPlan().data;

  return (
    <section className="mx-auto w-full max-w-6xl space-y-8 px-4 py-10">
      <header className="space-y-2">
        <h1 className="text-3xl font-bold tracking-tight">{t('billing.page.title')}</h1>
        <p className="max-w-3xl text-fg-muted">{t('billing.page.description')}</p>
      </header>
      {params.get('pago') === 'cancelado' ? (
        <Alert tone="info">{t('billing.page.canceledNotice')}</Alert>
      ) : null}
      {plans.data?.billing.simulated ? (
        <Alert tone="info">{t('billing.page.simulated')}</Alert>
      ) : null}
      {plans.isPending ? (
        <>
          <Spinner label={t('common.loading')} />
          {/* Reserva el sitio de las tres tarjetas: el pie no salta al llegar los planes. */}
          <ul className="grid gap-6 lg:grid-cols-3" aria-hidden="true">
            {[0, 1, 2].map((index) => (
              <li key={index} className="min-h-96 rounded-2xl border border-border" />
            ))}
          </ul>
        </>
      ) : null}
      {plans.isError ? <Alert tone="error">{describeError(plans.error, t)}</Alert> : null}
      {plans.data ? (
        <ul className="grid gap-6 lg:grid-cols-3">
          {plans.data.plans.map((plan) => {
            const current = myPlan?.plan === plan.code;
            return (
              <li
                key={plan.code}
                className={`flex flex-col gap-4 rounded-2xl border p-6 ${
                  current ? 'border-brand' : 'border-border'
                }`}
              >
                <div className="space-y-1">
                  <h2 className="text-2xl font-bold">{t(`billing.plans.${plan.code}`)}</h2>
                  <p className="text-sm text-fg-muted">{t(`billing.planHints.${plan.code}`)}</p>
                </div>
                {plan.code !== 'FREE' ? (
                  <p className="text-sm">
                    <span className="font-semibold">{t('billing.page.pricePending')}</span>
                    <span className="block text-xs text-fg-muted">
                      {t('billing.page.pricePendingHint')}
                    </span>
                  </p>
                ) : null}
                <ul className="space-y-2 text-sm" aria-label={t(`billing.plans.${plan.code}`)}>
                  {plan.features.map((feature) => (
                    <li key={feature.code} className="flex flex-wrap items-baseline gap-2">
                      <span aria-hidden="true">{feature.available ? '✓' : '·'}</span>
                      <span>{t(`billing.features.${feature.code}`)}</span>
                      {!feature.available ? (
                        <span className="rounded-full bg-surface-muted px-2 py-0.5 text-xs text-fg-muted">
                          {t('billing.page.comingSoon')}
                        </span>
                      ) : null}
                    </li>
                  ))}
                </ul>
                <div className="mt-auto">
                  <PlanAction plan={plan} current={current} />
                </div>
              </li>
            );
          })}
        </ul>
      ) : null}
      <p className="text-sm text-fg-muted">{t('billing.page.licenseNote')}</p>
    </section>
  );
}
