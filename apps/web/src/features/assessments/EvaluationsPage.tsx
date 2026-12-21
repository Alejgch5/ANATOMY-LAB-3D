import type { Assessment, StartAttemptRequest } from '@anatomy-lab/api-client';
import { Link, useNavigate } from 'react-router';

import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { buttonClasses } from '../../components/ui/buttonStyles';
import { Spinner } from '../../components/ui/Spinner';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { useLocale, useT } from '../../i18n';
import { describeError } from '../../utils/errors';
import { localName } from '../atlas/text';
import { useSession } from '../authentication/hooks';
import { useLearningItems } from '../learning/api';
import { learningPaths } from '../learning/paths';
import { usePublishedAssessments, useStartAttempt } from './api';
import { PracticeForm } from './components/PracticeForm';
import { assessmentPaths } from './paths';

function AssessmentCard({
  assessment,
  canStart,
  pending,
  onStart,
}: {
  assessment: Assessment;
  canStart: boolean;
  pending: boolean;
  onStart: () => void;
}) {
  const t = useT();
  const locale = useLocale();
  const facts = [
    t(`assessments.modes.${assessment.mode}`),
    t('assessments.home.questions', { count: assessment.question_count }),
    assessment.time_limit_minutes
      ? t('assessments.home.minutes', { count: assessment.time_limit_minutes })
      : null,
    assessment.station_seconds
      ? t('assessments.home.stationSeconds', { count: assessment.station_seconds })
      : null,
    assessment.passing_percent
      ? t('assessments.home.passing', { count: assessment.passing_percent })
      : null,
  ].filter(Boolean);
  return (
    <li className="flex flex-col gap-3 rounded-2xl border border-border p-4">
      <div className="space-y-1">
        <h3 className="font-semibold">{localName(assessment.title, locale)}</h3>
        {localName(assessment.description, locale) ? (
          <p className="text-sm text-fg-muted">{localName(assessment.description, locale)}</p>
        ) : null}
      </div>
      <p className="text-xs text-fg-muted">{facts.join(' · ')}</p>
      <p className="text-xs text-fg-muted">
        {assessment.kinds.map((kind) => t(`assessments.kinds.${kind}`)).join(' · ')}
      </p>
      {assessment.asset ? (
        <p className="text-xs text-fg-muted">
          {t('assessments.home.model', { title: assessment.asset.title })}
        </p>
      ) : null}
      {canStart ? (
        <Button
          className="mt-auto self-start"
          disabled={pending}
          onClick={onStart}
          aria-label={`${t('assessments.home.start')}: ${localName(assessment.title, locale)}`}
        >
          {t('assessments.home.start')}
        </Button>
      ) : null}
    </li>
  );
}

/** Laboratorio de evaluación (/evaluations): evaluaciones publicadas y práctica libre. */
export function EvaluationsPage() {
  const t = useT();
  useDocumentTitle(t('assessments.home.title'));
  const navigate = useNavigate();
  const { isAuthenticated } = useSession();
  const published = usePublishedAssessments();
  const cases = useLearningItems({ kind: 'CASE' });
  const start = useStartAttempt();
  const locale = useLocale();

  function begin(body: StartAttemptRequest) {
    start.mutate(body, {
      onSuccess: (attempt) => void navigate(assessmentPaths.attempt(attempt.id)),
    });
  }

  return (
    <section className="mx-auto w-full max-w-5xl space-y-8 px-4 py-10">
      <header className="space-y-3">
        <h1 className="text-3xl font-bold">{t('assessments.home.title')}</h1>
        <p className="max-w-3xl text-fg-muted">{t('assessments.home.description')}</p>
        <Alert tone="info">{t('assessments.home.formative')}</Alert>
        {isAuthenticated ? (
          <Link to={assessmentPaths.statistics} className={buttonClasses('secondary')}>
            {t('assessments.home.statistics')}
          </Link>
        ) : (
          <p className="text-sm">
            <Link to="/login" className="font-medium text-brand hover:underline">
              {t('nav.login')}
            </Link>{' '}
            · {t('assessments.home.signIn')}
          </p>
        )}
      </header>

      {start.isPending ? <Spinner label={t('assessments.home.starting')} /> : null}
      {start.isError ? <Alert tone="error">{describeError(start.error, t)}</Alert> : null}

      <section className="space-y-3" aria-labelledby="published-title">
        <h2 id="published-title" className="text-xl font-semibold">
          {t('assessments.home.published')}
        </h2>
        {published.isError ? (
          <Alert tone="error">
            {t('assessments.home.loadError')} {describeError(published.error, t)}
          </Alert>
        ) : !published.data ? (
          <Spinner label={t('common.loading')} />
        ) : published.data.length === 0 ? (
          <p className="text-sm text-fg-muted">{t('assessments.home.noPublished')}</p>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2">
            {published.data.map((assessment) => (
              <AssessmentCard
                key={assessment.slug}
                assessment={assessment}
                canStart={isAuthenticated}
                pending={start.isPending}
                onStart={() => begin({ assessment: assessment.slug })}
              />
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-3" aria-labelledby="cases-title">
        <h2 id="cases-title" className="text-xl font-semibold">
          {t('assessments.home.cases')}
        </h2>
        <p className="text-sm text-fg-muted">{t('assessments.home.casesHint')}</p>
        {!cases.data ? null : cases.data.length === 0 ? (
          <p className="text-sm text-fg-muted">{t('assessments.home.noCases')}</p>
        ) : (
          <ul className="divide-y divide-border rounded-xl border border-border">
            {cases.data.map((item) => (
              <li
                key={item.slug}
                className="flex flex-wrap items-center justify-between gap-3 p-3 text-sm"
              >
                <span>
                  <Link
                    to={learningPaths.activity(item.kind, item.slug)}
                    className="font-medium text-brand hover:underline"
                  >
                    {localName(item.title, locale)}
                  </Link>{' '}
                  <span className="text-fg-muted">
                    · {t('assessments.home.questions', { count: item.step_count })}
                  </span>
                </span>
                {isAuthenticated ? (
                  <Button
                    variant="secondary"
                    disabled={start.isPending}
                    onClick={() => begin({ case: item.slug })}
                    aria-label={`${t('assessments.home.solve')}: ${localName(item.title, locale)}`}
                  >
                    {t('assessments.home.solve')}
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>

      {isAuthenticated ? (
        <section className="rounded-2xl border border-border p-5">
          <PracticeForm pending={start.isPending} onStart={(practice) => begin({ practice })} />
        </section>
      ) : null}
    </section>
  );
}
