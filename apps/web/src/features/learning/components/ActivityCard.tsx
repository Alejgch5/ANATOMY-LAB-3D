import type { ActivityProgress, LearningItemSummary } from '@anatomy-lab/api-client';
import { Link } from 'react-router';

import { useLocale, useT } from '../../../i18n';
import { AcademicReviewBadge } from '../../atlas/components/AcademicReviewNotice';
import { FictitiousBadge } from '../../atlas/components/FictitiousBadge';
import { localName } from '../../atlas/text';
import { PlusBadge } from '../../billing/components/PlusLock';
import { learningPaths } from '../paths';
import { ProgressStatus } from './ProgressStatus';

/** Tarjeta de una actividad en el catálogo, la ficha o el panel de progreso. */
export function ActivityCard({
  item,
  progress,
  note,
}: {
  item: LearningItemSummary;
  progress?: ActivityProgress;
  note?: string;
}) {
  const t = useT();
  const locale = useLocale();
  return (
    <article className="flex h-full flex-col gap-2 rounded-xl border border-border bg-surface-raised p-4">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="font-semibold text-brand">{t(`learning.kinds.${item.kind}`)}</span>
        <span className="text-fg-muted">{t(`learning.levels.${item.level}`)}</span>
        {item.is_fictitious ? <FictitiousBadge /> : null}
        {item.access === 'PLUS' ? <PlusBadge /> : null}
        <AcademicReviewBadge review={item.academic_review} />
        <ProgressStatus progress={progress} />
      </div>
      <h3 className="text-base font-semibold">
        <Link
          to={learningPaths.activity(item.kind, item.slug)}
          className="hover:text-brand hover:underline"
        >
          {localName(item.title, locale)}
        </Link>
      </h3>
      <p className="line-clamp-3 text-sm text-fg-muted">{localName(item.summary, locale)}</p>
      <p className="mt-auto text-xs text-fg-muted">
        {[
          t('learning.minutes', { count: item.estimated_minutes }),
          item.kind === 'CASE'
            ? t('learning.questions', { count: item.step_count })
            : t('learning.steps', { count: item.step_count }),
          item.region ? localName(item.region.name, locale) : null,
        ]
          .filter(Boolean)
          .join(' · ')}
      </p>
      {note ? <p className="text-xs font-medium text-fg">{note}</p> : null}
    </article>
  );
}
