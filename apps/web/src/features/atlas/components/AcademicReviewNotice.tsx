import type { AcademicReviewState } from '@anatomy-lab/api-client';

import { useLocale, useT } from '../../../i18n';

const STYLES = {
  PENDING: 'bg-brand/10 text-brand-strong',
  CHANGES_REQUESTED: 'bg-warning/15 text-warning',
  APPROVED: 'bg-success/15 text-success',
} as const;

type Reviewable = Exclude<AcademicReviewState['status'], 'NOT_APPLICABLE'>;

function useReviewText(review: AcademicReviewState): string | null {
  const t = useT();
  const locale = useLocale();
  if (review.status === 'NOT_APPLICABLE') return null;
  const date = review.reviewed_at
    ? new Intl.DateTimeFormat(locale, { dateStyle: 'long' }).format(new Date(review.reviewed_at))
    : '';
  return t(`atlas.academicReview.${review.status}`, { date });
}

/** Estado de la revisión académica de la versión publicada (ADR 0032). Los datos ficticios
 * ya llevan su propio aviso, así que con ``NOT_APPLICABLE`` no muestra nada. */
export function AcademicReviewNotice({ review }: { review: AcademicReviewState }) {
  const text = useReviewText(review);
  if (text === null) return null;
  const status = review.status as Reviewable;
  return <p className={`rounded px-2 py-1 text-sm font-semibold ${STYLES[status]}`}>{text}</p>;
}

/** Versión compacta para las listas: la etiqueta corta y el texto completo como título. */
export function AcademicReviewBadge({ review }: { review: AcademicReviewState }) {
  const t = useT();
  const text = useReviewText(review);
  if (text === null) return null;
  const status = review.status as Reviewable;
  return (
    <span
      title={text}
      className={`rounded px-1.5 py-0.5 text-[11px] font-semibold ${STYLES[status]}`}
    >
      {t(`atlas.academicReview.short.${status}`)}
      <span className="sr-only">: {text}</span>
    </span>
  );
}
