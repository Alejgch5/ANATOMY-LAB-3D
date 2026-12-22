import type { CourseDetail, CourseItem, MyProgressEntry } from '@anatomy-lab/api-client';
import { Link, useNavigate } from 'react-router';

import { Alert } from '../../../components/ui/Alert';
import { Button } from '../../../components/ui/Button';
import { buttonClasses } from '../../../components/ui/buttonStyles';
import { ConfirmButton } from '../../../components/ui/ConfirmButton';
import { useLocale, useT } from '../../../i18n';
import { describeError } from '../../../utils/errors';
import { assessmentPaths } from '../../assessments/paths';
import { learningPaths } from '../../learning/paths';
import { useCourseActions, useCourseProgress, useStartCourseAttempt } from '../api';
import { coursePaths } from '../paths';
import { dateText, itemTitle, percentText } from '../text';
import { ItemFacts } from './ItemFacts';

/** Estado de un estudiante en un elemento: avance, intentos y resultados. */
function ItemStatus({ item, entry }: { item: CourseItem; entry: MyProgressEntry | undefined }) {
  const t = useT();
  const locale = useLocale();
  if (!entry) return null;
  const parts: string[] = [];
  if (item.kind === 'ACTIVITY') {
    const status = (entry.status ?? 'NOT_STARTED') as 'NOT_STARTED' | 'IN_PROGRESS' | 'COMPLETED';
    parts.push(t(`courses.item.status.${status}`));
    if (status === 'IN_PROGRESS' && entry.position != null && entry.step_count) {
      parts.push(t('courses.item.step', { position: entry.position + 1, total: entry.step_count }));
    }
    if (entry.late) parts.push(t('courses.item.late'));
  } else {
    const used = entry.attempts ?? 0;
    parts.push(
      entry.max_attempts
        ? t('courses.item.attempts', { used, max: entry.max_attempts })
        : t('courses.item.attemptsUnlimited', { count: used }),
    );
    if (entry.results_hidden && entry.results_available_at) {
      parts.push(
        t('courses.item.resultsOn', { date: dateText(entry.results_available_at, locale) }),
      );
    } else if (entry.best_score != null) {
      parts.push(t('courses.item.best', { value: percentText(entry.best_score, locale, t) }));
      if (entry.passed != null) {
        parts.push(entry.passed ? t('courses.item.passed') : t('courses.item.failed'));
      }
    }
  }
  return <p className="text-sm font-medium">{parts.join(' · ')}</p>;
}

function ItemAction({
  courseId,
  item,
  entry,
}: {
  courseId: string;
  item: CourseItem;
  entry: MyProgressEntry | undefined;
}) {
  const t = useT();
  const locale = useLocale();
  const navigate = useNavigate();
  const start = useStartCourseAttempt(courseId);
  const notYet = Boolean(item.available_from && new Date(item.available_from) > new Date());
  const title = itemTitle(item, locale);

  if (item.activity) {
    if (notYet) return <p className="text-sm text-fg-muted">{t('courses.item.notOpenYet')}</p>;
    return (
      <Link
        to={learningPaths.activity(item.activity.kind, item.activity.slug)}
        className={buttonClasses('secondary')}
        aria-label={`${t('courses.item.open')}: ${title}`}
      >
        {t('courses.item.open')}
      </Link>
    );
  }
  if (entry?.in_progress_attempt) {
    return (
      <Link
        to={assessmentPaths.attempt(entry.in_progress_attempt)}
        className={buttonClasses('primary')}
        aria-label={`${t('courses.item.continue')}: ${title}`}
      >
        {t('courses.item.continue')}
      </Link>
    );
  }
  if (!item.is_open) {
    return (
      <p className="text-sm text-fg-muted">
        {notYet ? t('courses.item.notOpenYet') : t('courses.item.closed')}
      </p>
    );
  }
  if (item.max_attempts && (entry?.attempts ?? 0) >= item.max_attempts) {
    return <p className="text-sm text-fg-muted">{t('courses.item.noAttemptsLeft')}</p>;
  }
  return (
    <div className="space-y-2">
      <Button
        disabled={start.isPending}
        aria-label={`${t('courses.item.start')}: ${title}`}
        onClick={() =>
          start.mutate(item.id, {
            onSuccess: (attempt) => void navigate(assessmentPaths.attempt(attempt.id)),
          })
        }
      >
        {t('courses.item.start')}
      </Button>
      {start.isError ? <Alert tone="error">{describeError(start.error, t)}</Alert> : null}
    </div>
  );
}

/** Vista del estudiante: módulos, elementos de su grupo, su avance y salir del curso. */
export function StudentCourse({ course }: { course: CourseDetail }) {
  const t = useT();
  const locale = useLocale();
  const navigate = useNavigate();
  const progress = useCourseProgress(course.id, course.my_role === 'STUDENT');
  const { leave } = useCourseActions(course.id);
  const entries = new Map((progress.data ?? []).map((entry) => [entry.item, entry]));
  const myGroup = course.groups.find((group) => group.id === course.my_group);
  const modules = course.modules.filter((module) => module.items.length > 0);

  return (
    <div className="space-y-8">
      {course.description ? <p className="max-w-3xl">{course.description}</p> : null}
      <p className="text-sm text-fg-muted">
        {[
          course.teachers.length > 0
            ? t('courses.course.teachers', {
                names: course.teachers
                  .map((teacher) => [teacher.first_name, teacher.last_name].join(' ').trim())
                  .join(', '),
              })
            : null,
          myGroup ? t('courses.course.myGroup', { name: myGroup.name }) : null,
        ]
          .filter(Boolean)
          .join(' · ')}
      </p>
      {course.status === 'ARCHIVED' ? (
        <Alert tone="info">{t('courses.course.archived')}</Alert>
      ) : null}
      {progress.isError ? <Alert tone="error">{describeError(progress.error, t)}</Alert> : null}
      {modules.length === 0 ? <p className="text-fg-muted">{t('courses.course.empty')}</p> : null}
      {modules.map((module) => (
        <section key={module.id} aria-labelledby={`module-${module.id}`} className="space-y-3">
          <div className="space-y-1">
            <h2 id={`module-${module.id}`} className="text-xl font-semibold">
              {module.title}
            </h2>
            {module.description ? (
              <p className="text-sm text-fg-muted">{module.description}</p>
            ) : null}
          </div>
          <ul className="space-y-3">
            {module.items.map((item) => (
              <li
                key={item.id}
                className="flex flex-col gap-3 rounded-2xl border border-border p-4 sm:flex-row sm:items-start sm:justify-between"
              >
                <div className="space-y-1">
                  <h3 className="font-semibold">{itemTitle(item, locale)}</h3>
                  <ItemFacts item={item} />
                  {item.notes ? <p className="text-sm">{item.notes}</p> : null}
                  <ItemStatus item={item} entry={entries.get(item.id)} />
                </div>
                <div className="shrink-0">
                  <ItemAction courseId={course.id} item={item} entry={entries.get(item.id)} />
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {course.my_role === 'STUDENT' ? (
        <div className="border-t border-border pt-6">
          <ConfirmButton
            label={t('courses.course.leave')}
            warning={t('courses.course.leaveConfirm')}
            variant="danger"
            pending={leave.isPending}
            onConfirm={() =>
              leave.mutate(undefined, { onSuccess: () => void navigate(coursePaths.home) })
            }
          />
          {leave.isError ? <Alert tone="error">{describeError(leave.error, t)}</Alert> : null}
        </div>
      ) : null}
    </div>
  );
}
