import { Link, useParams } from 'react-router';

import { Alert } from '../../components/ui/Alert';
import { Spinner } from '../../components/ui/Spinner';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { useLocale, useT } from '../../i18n';
import { describeError } from '../../utils/errors';
import { localName } from '../atlas/text';
import { paragraphs } from '../learning/text';
import { useAttempt } from './api';
import { AttemptPlayer } from './components/AttemptPlayer';
import { AttemptResults } from './components/AttemptResults';
import { assessmentPaths } from './paths';

/** Un intento (/evaluations/attempts/:attemptId): las preguntas o, al terminar, el resultado. */
export function AttemptPage() {
  const { attemptId = '' } = useParams();
  const t = useT();
  const locale = useLocale();
  const attempt = useAttempt(attemptId);
  const title = attempt.data?.assessment
    ? localName(attempt.data.assessment.title, locale)
    : attempt.data?.case
      ? localName(attempt.data.case.title, locale)
      : t('assessments.attempt.practiceTitle');
  useDocumentTitle(title);

  if (attempt.isError) {
    return (
      <section className="mx-auto w-full max-w-4xl space-y-4 px-4 py-10">
        <Alert tone="error">
          {t('assessments.attempt.loadError')} {describeError(attempt.error, t)}
        </Alert>
        <Link to={assessmentPaths.home} className="text-sm text-brand hover:underline">
          {t('assessments.results.back')}
        </Link>
      </section>
    );
  }
  if (!attempt.data) {
    return (
      <section className="mx-auto w-full max-w-4xl px-4 py-10">
        <Spinner label={t('common.loading')} />
      </section>
    );
  }
  const data = attempt.data;
  return (
    <section className="mx-auto w-full max-w-4xl space-y-6 px-4 py-10">
      <header className="space-y-1">
        <Link to={assessmentPaths.home} className="text-sm text-brand hover:underline">
          {t('assessments.results.back')}
        </Link>
        <h1 className="text-2xl font-bold">{title}</h1>
        <p className="text-sm text-fg-muted">
          {t(`assessments.modes.${data.mode}`)} · {t(`assessments.statuses.${data.status}`)}
          {data.asset ? ` · ${t('assessments.home.model', { title: data.asset.title })}` : ''}
        </p>
      </header>
      {data.case ? (
        <section
          aria-labelledby="case-presentation"
          className="space-y-2 rounded-2xl border border-border bg-surface-raised p-5"
        >
          <h2 id="case-presentation" className="text-lg font-semibold">
            {t('assessments.attempt.casePresentation')}
          </h2>
          {paragraphs(localName(data.case.presentation, locale)).map((paragraph) => (
            <p key={paragraph}>{paragraph}</p>
          ))}
        </section>
      ) : null}
      {data.status === 'IN_PROGRESS' ? (
        <AttemptPlayer key={data.id} attempt={data} />
      ) : (
        <AttemptResults attempt={data} />
      )}
    </section>
  );
}
