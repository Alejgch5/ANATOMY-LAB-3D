import type { Attempt } from '@anatomy-lab/api-client';
import { Link } from 'react-router';

import { Alert } from '../../../components/ui/Alert';
import { buttonClasses } from '../../../components/ui/buttonStyles';
import { useLocale, useT } from '../../../i18n';
import { formatDateTime, formatNumber } from '../../../utils/format';
import { viewerPath } from '../../atlas/paths';
import { localName } from '../../atlas/text';
import { coursePaths } from '../../courses/paths';
import { assessmentPaths } from '../paths';
import { MODEL_KINDS } from '../text';
import { Feedback, ReviewNotice } from './Feedback';

/** Resultado de un intento terminado y la revisión de cada pregunta con su corrección. */
export function AttemptResults({ attempt }: { attempt: Attempt }) {
  const t = useT();
  const locale = useLocale();
  const correct = attempt.correct_count ?? 0;
  // Evaluación del curso con resultados al cerrar el plazo (ADR 0046): aún no hay nota.
  const hiddenUntil = attempt.score_percent === null ? attempt.results_available_at : null;
  const course = attempt.assessment?.course ?? null;
  const verdict =
    attempt.passed === null
      ? t('assessments.results.noPassMark')
      : attempt.passed
        ? t('assessments.results.passed')
        : t('assessments.results.failed');

  return (
    <div className="space-y-6">
      <section
        aria-labelledby="results-title"
        className="space-y-2 rounded-2xl border border-border p-5"
      >
        <h2 id="results-title" className="text-xl font-semibold">
          {t('assessments.results.title')}
        </h2>
        {hiddenUntil ? (
          <Alert tone="info">
            {t('assessments.results.hidden', { date: formatDateTime(locale, hiddenUntil) })}
          </Alert>
        ) : (
          <>
            <p className="text-3xl font-bold" data-testid="attempt-score">
              {t('assessments.results.percent', {
                count: formatNumber(locale, attempt.score_percent ?? 0),
              })}
            </p>
            <p>
              {t('assessments.results.score', { correct, total: attempt.question_count })} ·{' '}
              {verdict}
            </p>
          </>
        )}
        {attempt.status === 'EXPIRED' ? (
          <Alert tone="info">{t('assessments.results.expired')}</Alert>
        ) : null}
        <div className="flex flex-wrap gap-3 pt-2">
          {course ? (
            <Link to={coursePaths.course(course.id)} className={buttonClasses('primary')}>
              {t('assessments.results.backToCourse')}
            </Link>
          ) : (
            <Link to={assessmentPaths.home} className={buttonClasses('primary')}>
              {t('assessments.results.again')}
            </Link>
          )}
          <Link to={assessmentPaths.statistics} className={buttonClasses('secondary')}>
            {t('assessments.home.statistics')}
          </Link>
        </div>
      </section>

      {hiddenUntil ? null : (
        <section aria-labelledby="review-title" className="space-y-4">
          <h2 id="review-title" className="text-xl font-semibold">
            {t('assessments.results.review')}
          </h2>
          <ol className="space-y-5">
            {attempt.items.map((item) => (
              <li key={item.position} className="space-y-2">
                <p className="text-xs font-medium tracking-wide text-fg-muted uppercase">
                  {t('assessments.attempt.question', {
                    position: item.position + 1,
                    total: attempt.items.length,
                  })}{' '}
                  · {t(`assessments.kinds.${item.kind}`)}
                </p>
                <h3 className="font-semibold">{localName(item.prompt, locale)}</h3>
                <ReviewNotice status={item.academic_status} />
                {item.feedback ? <Feedback item={item} feedback={item.feedback} /> : null}
                {/* Las preguntas 3D son de estructuras del modelo del intento; las demás pueden no
                  estar en él (su ficha enlaza con el modelo que las tiene). */}
                {attempt.asset &&
                MODEL_KINDS.includes(item.kind) &&
                item.feedback?.structures[0] ? (
                  <Link
                    to={viewerPath(attempt.asset.id, item.feedback.structures[0].id)}
                    className="text-sm text-brand hover:underline"
                  >
                    {t('assessments.results.viewInModel')}
                  </Link>
                ) : null}
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}
