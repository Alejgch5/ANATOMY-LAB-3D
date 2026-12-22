import type { CourseDetail } from '@anatomy-lab/api-client';
import { useState } from 'react';

import { Alert } from '../../../components/ui/Alert';
import { Button } from '../../../components/ui/Button';
import { Spinner } from '../../../components/ui/Spinner';
import { useLocale, useT } from '../../../i18n';
import { describeError } from '../../../utils/errors';
import { downloadGradebookCsv, useGradebook } from '../api';
import { cellText, gradebookItemTitle, personName } from '../text';
import { GroupFilter } from './GroupFilter';

/** Pestaña «Calificaciones»: estudiantes por elementos y exportación CSV (ADR 0046 y 0047). */
export function CourseGradebook({ course }: { course: CourseDetail }) {
  const t = useT();
  const locale = useLocale();
  const [group, setGroup] = useState('');
  const gradebook = useGradebook(course.id, group);
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState<unknown>(null);

  async function download() {
    setDownloading(true);
    setDownloadError(null);
    try {
      await downloadGradebookCsv(course.id, group);
    } catch (error) {
      setDownloadError(error);
    } finally {
      setDownloading(false);
    }
  }

  const data = gradebook.data;
  return (
    <div className="space-y-4">
      <p className="text-sm text-fg-muted">{t('courses.grades.privacy')}</p>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <GroupFilter groups={course.groups} value={group} onChange={setGroup} />
        <Button variant="secondary" disabled={downloading} onClick={() => void download()}>
          {downloading ? t('courses.grades.downloading') : t('courses.grades.download')}
        </Button>
      </div>
      {downloadError ? <Alert tone="error">{describeError(downloadError, t)}</Alert> : null}
      {gradebook.isPending ? <Spinner label={t('common.loading')} /> : null}
      {gradebook.isError ? <Alert tone="error">{describeError(gradebook.error, t)}</Alert> : null}
      {data && data.students.length === 0 ? (
        <p className="text-sm text-fg-muted">{t('courses.grades.empty')}</p>
      ) : null}
      {data && data.students.length > 0 ? (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm" aria-label={t('courses.grades.tableLabel')}>
            <thead className="border-b border-border text-fg-muted">
              <tr>
                <th scope="col" className="py-2 pr-3 font-medium">
                  {t('courses.grades.student')}
                </th>
                {data.items.map((item) => (
                  <th key={item.id} scope="col" className="min-w-36 py-2 pr-3 font-medium">
                    {gradebookItemTitle(item, locale)}
                  </th>
                ))}
                <th scope="col" className="py-2 font-medium">
                  {t('courses.grades.done')}
                </th>
              </tr>
            </thead>
            <tbody>
              {data.students.map((row) => (
                <tr key={row.user.id} className="border-b border-border align-top">
                  <th scope="row" className="py-2 pr-3 text-left font-normal">
                    <span className="font-medium">{personName(row.user)}</span>
                    <span className="block text-xs text-fg-muted">
                      {[row.user.email, row.group?.name].filter(Boolean).join(' · ')}
                    </span>
                  </th>
                  {row.cells.map((cell, index) => {
                    const item = data.items[index];
                    return (
                      <td key={item?.id ?? index} className="py-2 pr-3">
                        {item ? cellText(cell, item, t, locale) : ''}
                      </td>
                    );
                  })}
                  <td className="py-2">
                    {row.done}/{row.total}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  );
}
