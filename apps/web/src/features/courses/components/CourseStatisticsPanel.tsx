import type { CourseDetail } from '@anatomy-lab/api-client';
import { useState } from 'react';
import { Link } from 'react-router';

import { Alert } from '../../../components/ui/Alert';
import { Spinner } from '../../../components/ui/Spinner';
import { useLocale, useT } from '../../../i18n';
import { describeError } from '../../../utils/errors';
import { atlasPaths } from '../../atlas/paths';
import { localName } from '../../atlas/text';
import { useCourseStatistics } from '../api';
import { gradebookItemTitle, percentText } from '../text';
import { GroupFilter } from './GroupFilter';

function CountList({
  title,
  rows,
}: {
  title: string;
  rows: { key: string; label: string; answered: number; correct: number }[];
}) {
  const t = useT();
  return (
    <section className="space-y-2 rounded-2xl border border-border p-4">
      <h3 className="font-semibold">{title}</h3>
      {rows.length === 0 ? (
        <p className="text-sm text-fg-muted">{t('courses.statistics.noAnswers')}</p>
      ) : (
        <ul className="space-y-1 text-sm">
          {rows.map((row) => (
            <li key={row.key} className="flex justify-between gap-3">
              <span>{row.label}</span>
              <span className="text-fg-muted">
                {t('courses.statistics.answered', { correct: row.correct, answered: row.answered })}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Pestaña «Estadísticas» del curso: por elemento, por tipo, sistema, región y errores. */
export function CourseStatisticsPanel({ course }: { course: CourseDetail }) {
  const t = useT();
  const locale = useLocale();
  const [group, setGroup] = useState('');
  const statistics = useCourseStatistics(course.id, group);
  const data = statistics.data;
  const percent = (value: number | null | undefined) =>
    value == null ? '—' : percentText(value, locale, t);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        {data ? (
          <p className="font-medium">
            {t('courses.statistics.studentsCount', { count: data.students })}
          </p>
        ) : (
          <span />
        )}
        <GroupFilter groups={course.groups} value={group} onChange={setGroup} />
      </div>
      {statistics.isPending ? <Spinner label={t('common.loading')} /> : null}
      {statistics.isError ? <Alert tone="error">{describeError(statistics.error, t)}</Alert> : null}
      {data ? (
        <>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[36rem] text-left text-sm">
              <thead className="border-b border-border text-fg-muted">
                <tr>
                  <th className="py-2 pr-3 font-medium">{t('courses.statistics.item')}</th>
                  <th className="py-2 pr-3 font-medium">{t('courses.statistics.started')}</th>
                  <th className="py-2 pr-3 font-medium">{t('courses.statistics.completed')}</th>
                  <th className="py-2 pr-3 font-medium">{t('courses.statistics.average')}</th>
                  <th className="py-2 font-medium">{t('courses.statistics.passRate')}</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((item) => (
                  <tr key={item.id} className="border-b border-border">
                    <td className="py-2 pr-3">{gradebookItemTitle(item, locale)}</td>
                    <td className="py-2 pr-3">
                      {item.started}/{item.students}
                    </td>
                    <td className="py-2 pr-3">
                      {item.completed}/{item.students}
                    </td>
                    <td className="py-2 pr-3">{percent(item.average_score)}</td>
                    <td className="py-2">{percent(item.pass_rate)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="grid gap-4 md:grid-cols-3">
            <CountList
              title={t('courses.statistics.byKind')}
              rows={data.by_kind.map((row) => ({
                key: row.kind,
                label: t(`assessments.kinds.${row.kind}`),
                answered: row.answered,
                correct: row.correct,
              }))}
            />
            <CountList
              title={t('courses.statistics.bySystem')}
              rows={data.by_system.map((row) => ({
                key: row.key,
                label: localName(row.name, locale),
                answered: row.answered,
                correct: row.correct,
              }))}
            />
            <CountList
              title={t('courses.statistics.byRegion')}
              rows={data.by_region.map((row) => ({
                key: row.key,
                label: localName(row.name, locale),
                answered: row.answered,
                correct: row.correct,
              }))}
            />
          </div>
          <section className="space-y-2 rounded-2xl border border-border p-4">
            <h3 className="font-semibold">{t('courses.statistics.errors')}</h3>
            {data.frequent_errors.length === 0 ? (
              <p className="text-sm text-fg-muted">{t('courses.statistics.noAnswers')}</p>
            ) : (
              <ol className="space-y-1 text-sm">
                {data.frequent_errors.map((row) => (
                  <li key={row.structure.id} className="flex justify-between gap-3">
                    <Link
                      to={atlasPaths.structure(row.structure.id)}
                      className="text-brand hover:underline"
                    >
                      {localName(row.structure.name, locale)}
                    </Link>
                    <span className="text-fg-muted">
                      {t('courses.statistics.errorsCount', { count: row.errors })}
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </>
      ) : null}
    </div>
  );
}
