import { Link } from 'react-router';

import { Alert } from '../../components/ui/Alert';
import { Spinner } from '../../components/ui/Spinner';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { useLocale, useT } from '../../i18n';
import { describeError } from '../../utils/errors';
import { formatDate } from '../../utils/format';
import { EmailVerificationNotice } from '../authentication/EmailVerificationNotice';
import { useCurrentUser } from '../authentication/hooks';

export function DashboardPage() {
  const t = useT();
  const locale = useLocale();
  useDocumentTitle(t('dashboard.title'));
  const currentUser = useCurrentUser();
  const user = currentUser.data;

  return (
    <section className="mx-auto w-full max-w-4xl space-y-8 px-4 py-12">
      <header className="space-y-1">
        <p className="text-sm font-medium text-brand">{t('dashboard.title')}</p>
        <h1 className="text-3xl font-bold tracking-tight">
          {user
            ? t('dashboard.welcome', { name: user.first_name || user.email })
            : t('common.loading')}
        </h1>
      </header>

      <EmailVerificationNotice />
      {currentUser.isPending ? <Spinner label={t('common.loading')} /> : null}
      {currentUser.isError ? (
        <Alert tone="error">
          {t('dashboard.loadError')} {describeError(currentUser.error, t)}
        </Alert>
      ) : null}

      {user ? (
        <div className="grid gap-6 md:grid-cols-2">
          <article className="rounded-xl border border-border bg-surface-raised p-6">
            <h2 className="text-lg font-semibold">{t('dashboard.accountTitle')}</h2>
            <dl className="mt-4 space-y-3 text-sm">
              <div>
                <dt className="text-fg-muted">{t('dashboard.email')}</dt>
                <dd className="font-medium">{user.email}</dd>
              </div>
              <div>
                <dt className="text-fg-muted">{t('dashboard.roles')}</dt>
                <dd className="mt-1 flex flex-wrap gap-2">
                  {user.roles.map((role) => (
                    <span
                      key={role}
                      className="rounded-full bg-brand/10 px-2.5 py-1 text-xs font-semibold text-brand-strong"
                    >
                      {t(`roles.${role}`)}
                    </span>
                  ))}
                </dd>
              </div>
              <div>
                <dt className="text-fg-muted">{t('dashboard.memberSince')}</dt>
                <dd className="font-medium">{formatDate(locale, user.date_joined)}</dd>
              </div>
            </dl>
          </article>
          <article className="rounded-xl border border-border bg-surface-raised p-6">
            <h2 className="text-lg font-semibold">{t('dashboard.nextTitle')}</h2>
            <p className="mt-4 text-sm text-fg-muted">{t('dashboard.nextText')}</p>
            <div className="mt-4 flex flex-wrap gap-4 text-sm font-semibold">
              <Link to="/learning" className="text-brand hover:underline">
                {t('dashboard.openLearning')}
              </Link>
              <Link to="/app/progress" className="text-brand hover:underline">
                {t('learning.progress.dashboardLink')}
              </Link>
              <Link to="/app/courses" className="text-brand hover:underline">
                {t('courses.nav')}
              </Link>
              <Link to="/app/subscription" className="text-brand hover:underline">
                {t('billing.subscription.title')}
              </Link>
              <Link to="/library" className="text-brand hover:underline">
                {t('learning.library.nav')}
              </Link>
              <Link to="/atlas" className="text-brand hover:underline">
                {t('atlas.nav')}
              </Link>
              <Link to="/viewer" className="text-brand hover:underline">
                {t('viewer.nav')}
              </Link>
            </div>
          </article>
        </div>
      ) : null}
    </section>
  );
}
