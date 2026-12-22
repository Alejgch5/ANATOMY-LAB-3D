import type { CourseGroup, CourseItem } from '@anatomy-lab/api-client';

import { useLocale, useT } from '../../../i18n';
import { dateText } from '../text';

/** Tipo, ventana, intentos y grupos de un elemento del curso, en una línea. */
export function ItemFacts({ item, groups }: { item: CourseItem; groups?: CourseGroup[] }) {
  const t = useT();
  const locale = useLocale();
  const assessment = item.assessment;
  const kind = assessment
    ? [
        t('courses.item.assessment'),
        t(`assessments.modes.${assessment.mode}`),
        t('courses.item.questions', { count: assessment.question_count }),
        assessment.time_limit_minutes
          ? t('courses.item.minutes', { count: assessment.time_limit_minutes })
          : null,
        assessment.passing_percent
          ? t('courses.item.passing', { count: assessment.passing_percent })
          : null,
      ]
        .filter(Boolean)
        .join(' · ')
    : item.activity
      ? t(`learning.kinds.${item.activity.kind}`)
      : '';
  const window = [
    item.available_from
      ? t('courses.item.availableFrom', { date: dateText(item.available_from, locale) })
      : null,
    item.due_at ? t('courses.item.dueAt', { date: dateText(item.due_at, locale) }) : null,
    assessment && item.max_attempts
      ? t('courses.item.maxAttempts', { count: item.max_attempts })
      : null,
    assessment && item.results_visibility === 'AFTER_CLOSE'
      ? t('courses.item.resultsAfterClose')
      : null,
  ].filter(Boolean);
  const groupNames = (groups ?? [])
    .filter((group) => item.group_ids.includes(group.id))
    .map((group) => group.name);

  return (
    <div className="space-y-1 text-xs text-fg-muted">
      <p>{kind}</p>
      {window.length > 0 ? <p>{window.join(' · ')}</p> : null}
      {groups && groupNames.length > 0 ? (
        <p>{t('courses.item.groupsOnly', { names: groupNames.join(', ') })}</p>
      ) : null}
    </div>
  );
}
