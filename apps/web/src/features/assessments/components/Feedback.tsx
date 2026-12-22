import type { AttemptFeedback, AttemptItem } from '@anatomy-lab/api-client';
import { Link } from 'react-router';

import { AlertCircleIcon, CheckCircleIcon } from '../../../components/icons';
import { useLocale, useT } from '../../../i18n';
import { atlasPaths } from '../../atlas/paths';
import { localName } from '../../atlas/text';
import { optionLabel } from '../text';

/** Estado de la revisión académica de los datos de la pregunta (ADR 0032). */
export function ReviewNotice({ status }: { status: AttemptItem['academic_status'] }) {
  const t = useT();
  if (status === 'APPROVED') return null;
  return (
    <p className="text-xs text-warning">
      {status === 'NOT_APPLICABLE'
        ? t('assessments.attempt.fictitious')
        : t('assessments.attempt.pendingReview')}
    </p>
  );
}

/** Corrección de una pregunta: veredicto, respuesta correcta, explicación, fichas y fuentes. */
export function Feedback({ item, feedback }: { item: AttemptItem; feedback: AttemptFeedback }) {
  const t = useT();
  const locale = useLocale();
  const verdict =
    feedback.is_correct === null
      ? t('assessments.feedback.unanswered')
      : feedback.is_correct
        ? t('assessments.feedback.correct')
        : t('assessments.feedback.incorrect');
  const Icon = feedback.is_correct ? CheckCircleIcon : AlertCircleIcon;
  const tone = feedback.is_correct
    ? 'border-success/40 bg-success/10'
    : 'border-danger/40 bg-danger/10';
  const structureNames = feedback.structures.map((entry) => localName(entry.name, locale));
  let correct = '';
  if (feedback.correct_options.length > 0) {
    correct = feedback.correct_options
      .map((id) => optionLabel(item.options, id, locale))
      .join(', ');
  } else if (item.kind === 'IDENTIFY_3D') {
    correct = structureNames.join(', ');
  } else if (item.kind === 'SPOTTER') {
    correct = structureNames[0] ?? '';
  }
  const given = item.answer?.option
    ? optionLabel(item.options, item.answer.option, locale)
    : (item.answer?.text ?? '');
  const accepted = feedback.accepted_names;

  return (
    <section
      aria-label={verdict}
      data-testid="question-feedback"
      className={`space-y-3 rounded-xl border p-4 text-sm ${tone}`}
    >
      <p className="flex items-center gap-2 text-base font-semibold" role="status">
        <Icon width={18} height={18} aria-hidden="true" />
        {verdict}
      </p>
      {correct ? <p>{t('assessments.feedback.correctAnswer', { answer: correct })}</p> : null}
      {given ? <p>{t('assessments.feedback.yourAnswer', { answer: given })}</p> : null}
      {item.kind === 'IDENTIFY_3D' ? (
        <p className="text-fg-muted">{t('assessments.feedback.correctHighlighted')}</p>
      ) : null}
      {accepted && (accepted.es.length > 0 || accepted.en.length > 0) ? (
        <div>
          <p className="font-medium">{t('assessments.feedback.acceptedNames')}</p>
          <p className="text-fg-muted">{[...accepted.es, ...accepted.en].join(' · ')}</p>
        </div>
      ) : null}
      <p>{localName(feedback.explanation, locale)}</p>
      {feedback.structures.length > 0 ? (
        <div>
          <p className="font-medium">{t('assessments.feedback.structures')}</p>
          <ul className="flex flex-wrap gap-x-3 gap-y-1">
            {feedback.structures.map((entry) => (
              <li key={entry.id}>
                <Link to={atlasPaths.structure(entry.id)} className="text-brand hover:underline">
                  {localName(entry.name, locale) || entry.code}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {feedback.sources.length > 0 ? (
        <div>
          <p className="font-medium">{t('assessments.feedback.sources')}</p>
          <ul className="list-disc space-y-0.5 pl-5 text-xs text-fg-muted">
            {feedback.sources.map((source) => (
              <li key={`${source.title}|${source.locator}`}>
                {source.url ? (
                  <a href={source.url} className="text-brand underline" rel="noreferrer">
                    {source.title}
                  </a>
                ) : (
                  source.title
                )}
                {source.locator ? ` · ${source.locator}` : ''}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
