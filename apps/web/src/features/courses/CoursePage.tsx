import type { CourseDetail } from '@anatomy-lab/api-client';
import { Link, useParams, useSearchParams } from 'react-router';

import { Alert } from '../../components/ui/Alert';
import { Spinner } from '../../components/ui/Spinner';
import { type TabOption, Tabs } from '../../components/ui/Tabs';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { useT } from '../../i18n';
import { describeError } from '../../utils/errors';
import { useCourse } from './api';
import { CourseContent } from './components/CourseContent';
import { CourseGradebook } from './components/CourseGradebook';
import { CourseSettings } from './components/CourseSettings';
import { CourseStatisticsPanel } from './components/CourseStatisticsPanel';
import { CourseStudents } from './components/CourseStudents';
import { StudentCourse } from './components/StudentCourse';
import { coursePaths } from './paths';
import { courseMeta } from './text';

const TABS = ['content', 'students', 'grades', 'statistics', 'settings'] as const;
type Tab = (typeof TABS)[number];
const TAB_PARAM = 'seccion';

/** Panel docente del curso: una pestaña por tarea (sección 12: docente). */
function TeacherCourse({ course }: { course: CourseDetail }) {
  const t = useT();
  const [params, setParams] = useSearchParams();
  const requested = params.get(TAB_PARAM) as Tab | null;
  const tab: Tab = requested && TABS.includes(requested) ? requested : 'content';
  const tabs: TabOption<Tab>[] = TABS.map((value) => ({
    value,
    label: t(`courses.course.tabs.${value}`),
  }));
  return (
    <Tabs
      label={t('courses.course.tabsLabel')}
      tabs={tabs}
      selected={tab}
      onSelect={(value) => setParams({ [TAB_PARAM]: value }, { replace: true })}
    >
      {tab === 'content' ? <CourseContent course={course} /> : null}
      {tab === 'students' ? <CourseStudents course={course} /> : null}
      {tab === 'grades' ? <CourseGradebook course={course} /> : null}
      {tab === 'statistics' ? <CourseStatisticsPanel course={course} /> : null}
      {tab === 'settings' ? <CourseSettings course={course} /> : null}
    </Tabs>
  );
}

/** Curso (/app/courses/:courseId): vista del estudiante o panel docente. */
export function CoursePage() {
  const t = useT();
  const { courseId = '' } = useParams();
  const course = useCourse(courseId);
  useDocumentTitle(course.data?.title ?? t('courses.home.title'));
  const data = course.data;
  // La administración institucional gestiona el curso como el profesorado (sección 12).
  const manages = Boolean(data && (data.can_teach || data.can_administer));

  return (
    <section className="mx-auto w-full max-w-6xl space-y-6 px-4 py-10">
      <Link to={coursePaths.home} className="text-sm font-medium text-brand hover:underline">
        ← {t('courses.course.back')}
      </Link>
      {course.isPending ? <Spinner label={t('common.loading')} /> : null}
      {course.isError ? (
        <Alert tone="error">
          {t('courses.course.loadError')} {describeError(course.error, t)}
        </Alert>
      ) : null}
      {data ? (
        <>
          <header className="space-y-1">
            <p className="text-sm font-medium text-brand">{data.institution.name}</p>
            <h1 className="text-3xl font-bold tracking-tight">{data.title}</h1>
            <p className="text-fg-muted">{courseMeta(data, t)}</p>
          </header>
          {!data.licensed ? <Alert tone="info">{t('billing.institution.readOnly')}</Alert> : null}
          {manages ? <TeacherCourse course={data} /> : <StudentCourse course={data} />}
        </>
      ) : null}
    </section>
  );
}
