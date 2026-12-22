import type { CourseSummary, Institution } from '@anatomy-lab/api-client';
import { type FormEvent, useState } from 'react';
import { Link, useNavigate } from 'react-router';

import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Spinner } from '../../components/ui/Spinner';
import { TextField } from '../../components/ui/TextField';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { useT } from '../../i18n';
import { apiFieldError, describeError } from '../../utils/errors';
import { useCurrentUser } from '../authentication/hooks';
import { useCreateCourse, useMyInstitutions, useMyInvitations } from '../institutions/api';
import { useJoinCourse, useMyCourses } from './api';
import { coursePaths } from './paths';
import { courseMeta } from './text';

const SELECT =
  'mt-1 w-full rounded-lg border border-border-strong bg-surface-raised px-3 py-2 text-sm text-fg';

function CourseCard({ course }: { course: CourseSummary }) {
  const t = useT();
  return (
    <li className="flex flex-col gap-2 rounded-2xl border border-border p-4">
      <p className="text-xs font-medium text-fg-muted">{course.institution.name}</p>
      <h3 className="font-semibold">
        <Link to={coursePaths.course(course.id)} className="hover:underline">
          {course.title}
        </Link>
      </h3>
      <p className="text-sm text-fg-muted">{courseMeta(course, t)}</p>
      <p className="text-xs text-fg-muted">
        {[
          course.my_role ? t(`courses.courseRoles.${course.my_role}`) : null,
          t('courses.common.students', { count: course.counts.students }),
          t('courses.common.items', { count: course.counts.items }),
        ]
          .filter(Boolean)
          .join(' · ')}
      </p>
    </li>
  );
}

function JoinForm() {
  const t = useT();
  const navigate = useNavigate();
  const join = useJoinCourse();
  const [code, setCode] = useState('');

  function submit(event: FormEvent) {
    event.preventDefault();
    join.mutate(code, {
      onSuccess: (course) => void navigate(coursePaths.course(course.id)),
    });
  }

  const fieldError = apiFieldError(join.error, 'code');
  return (
    <form onSubmit={submit} className="space-y-3 rounded-2xl border border-border p-4">
      <h2 className="text-lg font-semibold">{t('courses.join.title')}</h2>
      <TextField
        label={t('courses.join.code')}
        hint={t('courses.join.hint')}
        value={code}
        autoComplete="off"
        autoCapitalize="characters"
        spellCheck={false}
        maxLength={16}
        required
        error={fieldError}
        onChange={(event) => setCode(event.target.value)}
      />
      {join.isError && !fieldError ? (
        <Alert tone="error">{describeError(join.error, t)}</Alert>
      ) : null}
      <Button type="submit" disabled={join.isPending || code.trim() === ''}>
        {join.isPending ? t('courses.join.pending') : t('courses.join.submit')}
      </Button>
    </form>
  );
}

/** Crear un curso en una de las instituciones donde soy docente o administración. */
function CreateCourseForm({ institutions }: { institutions: Institution[] }) {
  const t = useT();
  const navigate = useNavigate();
  const create = useCreateCourse();
  const [institutionId, setInstitutionId] = useState(institutions[0]?.id ?? '');
  const [title, setTitle] = useState('');
  const [code, setCode] = useState('');
  const [term, setTerm] = useState('');

  function submit(event: FormEvent) {
    event.preventDefault();
    create.mutate(
      { institutionId, body: { title, code, term } },
      { onSuccess: (course) => void navigate(coursePaths.course(course.id)) },
    );
  }

  return (
    <form onSubmit={submit} className="space-y-3 rounded-2xl border border-border p-4">
      <h2 className="text-lg font-semibold">{t('courses.create.title')}</h2>
      <p className="text-sm text-fg-muted">{t('courses.create.hint')}</p>
      {institutions.length > 1 ? (
        <label className="block text-sm font-medium">
          {t('courses.create.institution')}
          <select
            className={SELECT}
            value={institutionId}
            onChange={(event) => setInstitutionId(event.target.value)}
          >
            {institutions.map((institution) => (
              <option key={institution.id} value={institution.id}>
                {institution.name}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <p className="text-sm">
          {t('courses.create.institution')}: <strong>{institutions[0]?.name}</strong>
        </p>
      )}
      <TextField
        label={t('courses.create.courseTitle')}
        value={title}
        required
        maxLength={200}
        error={apiFieldError(create.error, 'title')}
        onChange={(event) => setTitle(event.target.value)}
      />
      <div className="grid gap-3 sm:grid-cols-2">
        <TextField
          label={t('courses.create.code')}
          value={code}
          maxLength={40}
          onChange={(event) => setCode(event.target.value)}
        />
        <TextField
          label={t('courses.create.term')}
          value={term}
          maxLength={40}
          onChange={(event) => setTerm(event.target.value)}
        />
      </div>
      {create.isError && !apiFieldError(create.error, 'title') ? (
        <Alert tone="error">{describeError(create.error, t)}</Alert>
      ) : null}
      <Button type="submit" disabled={create.isPending || title.trim() === ''}>
        {create.isPending ? t('courses.create.pending') : t('courses.create.submit')}
      </Button>
    </form>
  );
}

/** Mis cursos (/app/courses): cursos, entrada con código, invitaciones y creación de cursos. */
export function CoursesPage() {
  const t = useT();
  useDocumentTitle(t('courses.home.title'));
  // El usuario de la API: se actualiza al verificar el correo (el de la sesión, no).
  const user = useCurrentUser().data;
  const courses = useMyCourses();
  const institutions = useMyInstitutions().data ?? [];
  const invitations = useMyInvitations(Boolean(user?.email_verified)).data ?? [];
  const teaching = institutions.filter(
    (institution) =>
      institution.is_active &&
      institution.my_roles.some((role) => role === 'TEACHER' || role === 'INSTITUTION_ADMIN'),
  );
  const administered = institutions.filter((institution) =>
    institution.my_roles.includes('INSTITUTION_ADMIN'),
  );

  return (
    <section className="mx-auto w-full max-w-5xl space-y-8 px-4 py-10">
      <header className="space-y-2">
        <h1 className="text-3xl font-bold tracking-tight">{t('courses.home.title')}</h1>
        <p className="max-w-3xl text-fg-muted">{t('courses.home.description')}</p>
      </header>

      {invitations.length > 0 ? (
        <Alert tone="info">
          {t('courses.home.invitations', { count: invitations.length })}{' '}
          <Link to={coursePaths.invitations} className="font-semibold text-brand hover:underline">
            {t('courses.home.seeInvitations')}
          </Link>
        </Alert>
      ) : null}

      {courses.isPending ? <Spinner label={t('common.loading')} /> : null}
      {courses.isError ? (
        <Alert tone="error">
          {t('courses.home.loadError')} {describeError(courses.error, t)}
        </Alert>
      ) : null}
      {courses.data ? (
        courses.data.length > 0 ? (
          <ul className="grid gap-4 md:grid-cols-2">
            {courses.data.map((course) => (
              <CourseCard key={course.id} course={course} />
            ))}
          </ul>
        ) : (
          <p className="text-fg-muted">{t('courses.home.empty')}</p>
        )
      ) : null}

      <div className="grid gap-6 md:grid-cols-2">
        <JoinForm />
        {teaching.length > 0 ? <CreateCourseForm institutions={teaching} /> : null}
      </div>

      {administered.length > 0 ? (
        <section className="space-y-2">
          <h2 className="text-lg font-semibold">{t('courses.home.administration')}</h2>
          <ul className="flex flex-wrap gap-4 text-sm font-semibold">
            {administered.map((institution) => (
              <li key={institution.id}>
                <Link
                  to={coursePaths.institution(institution.id)}
                  className="text-brand hover:underline"
                >
                  {t('courses.home.administer', { name: institution.name })}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </section>
  );
}
