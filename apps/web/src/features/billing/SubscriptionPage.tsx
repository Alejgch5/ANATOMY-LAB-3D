import { Link, useSearchParams } from 'react-router';

import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { ConfirmButton } from '../../components/ui/ConfirmButton';
import { Spinner } from '../../components/ui/Spinner';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { useLocale, useT } from '../../i18n';
import { describeError } from '../../utils/errors';
import { formatDate } from '../../utils/format';
import { useMyPlan, useSubscriptionActions } from './api';
import { billingPaths } from './paths';

/** Mi plan (/app/subscription): estado, renovación, cancelación y funciones. */
export function SubscriptionPage() {
  const t = useT();
  const locale = useLocale();
  useDocumentTitle(t('billing.subscription.title'));
  const [params] = useSearchParams();
  const plan = useMyPlan();
  const { cancel, resume } = useSubscriptionActions();
  const data = plan.data;
  const subscription = data?.subscription ?? null;
  const failure = cancel.error ?? resume.error;

  function periodText(): string | null {
    if (!subscription) return null;
    if (subscription.current_period_end === null) return t('billing.subscription.noEnd');
    const date = formatDate(locale, subscription.current_period_end);
    if (subscription.status === 'PAST_DUE' && subscription.access_until) {
      return t('billing.subscription.accessUntil', {
        date: formatDate(locale, subscription.access_until),
      });
    }
    return subscription.cancel_at_period_end || subscription.provider === 'manual'
      ? t('billing.subscription.endsOn', { date })
      : t('billing.subscription.renews', { date });
  }

  return (
    <section className="mx-auto w-full max-w-3xl space-y-6 px-4 py-10">
      <header className="space-y-2">
        <h1 className="text-3xl font-bold tracking-tight">{t('billing.subscription.title')}</h1>
      </header>
      {params.get('pago') === 'ok' ? (
        <Alert tone="success">{t('billing.subscription.paymentOk')}</Alert>
      ) : null}
      {plan.isPending ? <Spinner label={t('common.loading')} /> : null}
      {plan.isError ? <Alert tone="error">{describeError(plan.error, t)}</Alert> : null}
      {failure ? <Alert tone="error">{describeError(failure, t)}</Alert> : null}
      {data ? (
        <>
          <dl className="grid gap-4 rounded-2xl border border-border p-5 sm:grid-cols-3">
            <div>
              <dt className="text-sm text-fg-muted">{t('billing.subscription.plan')}</dt>
              <dd className="text-2xl font-bold" data-testid="my-plan">
                {t(`billing.plans.${data.plan}`)}
              </dd>
            </div>
            <div>
              <dt className="text-sm text-fg-muted">{t('billing.subscription.source')}</dt>
              <dd className="font-medium">{t(`billing.sources.${data.source}`)}</dd>
            </div>
            {subscription ? (
              <div>
                <dt className="text-sm text-fg-muted">{t('billing.subscription.status')}</dt>
                <dd className="font-medium">
                  {t(`billing.statuses.${subscription.status}`)}
                  <span className="block text-sm font-normal text-fg-muted">{periodText()}</span>
                </dd>
              </div>
            ) : null}
          </dl>
          {subscription?.status === 'PAST_DUE' ? (
            <Alert tone="info">{t('billing.subscription.pastDue')}</Alert>
          ) : null}
          {data.institutions.length > 0 ? (
            <p className="text-sm">
              {t('billing.subscription.viaInstitution', {
                names: data.institutions.map((row) => row.name).join(', '),
              })}
            </p>
          ) : null}
          {subscription && subscription.provider === 'manual' ? (
            <p className="text-sm text-fg-muted">{t('billing.subscription.manualNote')}</p>
          ) : null}
          {subscription && data.source === 'SUBSCRIPTION' ? (
            subscription.cancel_at_period_end ? (
              <Button disabled={resume.isPending} onClick={() => resume.mutate()}>
                {t('billing.subscription.resume')}
              </Button>
            ) : (
              <ConfirmButton
                label={t('billing.subscription.cancel')}
                warning={t('billing.subscription.cancelConfirm')}
                variant="danger"
                pending={cancel.isPending}
                onConfirm={() => cancel.mutate()}
              />
            )
          ) : null}
          {data.plan === 'FREE' ? (
            <Link to={billingPaths.plans} className="font-semibold text-brand hover:underline">
              {t('billing.subscription.upgrade')}
            </Link>
          ) : null}
          <section className="space-y-2">
            <h2 className="text-lg font-semibold">{t('billing.subscription.features')}</h2>
            <ul className="grid gap-1 text-sm sm:grid-cols-2">
              {data.features.map((feature) => (
                <li key={feature}>✓ {t(`billing.features.${feature}`)}</li>
              ))}
            </ul>
          </section>
        </>
      ) : null}
    </section>
  );
}
