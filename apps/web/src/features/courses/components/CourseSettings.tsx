import type { CourseDetail, CourseStatus } from '@anatomy-lab/api-client';
import { type FormEvent, useId, useState } from 'react';

import { Alert } from '../../../components/ui/Alert';
import { Button } from '../../../components/ui/Button';
import { ConfirmButton } from '../../../components/ui/ConfirmButton';
import { TextField } from '../../../components/ui/TextField';
import { useT } from '../../../i18n';
import { apiFieldError, describeError } from '../../../utils/errors';
import { useCourseActions, useInstitutionTeachers } from '../api';
import { personName } from '../text';
import { SELECT } from './ItemForms';

const STATUSES: CourseStatus[] = ['DRAFT', 'ACTIVE', 'ARCHIVED'];

function CourseForm({ course }: { course: CourseDetail }) {
  const t = useT();
  const ids = useId();
  const { update } = useCourseActions(course.id);
  const [title, setTitle] = useState(course.title);
  const [code, setCode] = useState(course.code);
  const [term, setTerm] = useState(course.term);
  const [description, setDescription] = useState(course.description);
  const [status, setStatus] = useState<CourseStatus>(course.status);
  const [saved, setSaved] = useState(false);

  function submit(event: FormEvent) {
    event.preventDefault();
    setSaved(false);
    update.mutate({ title, code, term, description, status }, { onSuccess: () => setSaved(true) });
  }

  return (
    <form onSubmit={submit} className="space-y-4 rounded-2xl border border-border p-4">
      <h3 className="text-lg font-semibold">{t('courses.settings.title')}</h3>
      <TextField
        label={t('courses.settings.courseTitle')}
        value={title}
        required
        maxLength={200}
        error={apiFieldError(update.error, 'title')}
        onChange={(event) => setTitle(event.target.value)}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          label={t('courses.settings.code')}
          value={code}
          maxLength={40}
          onChange={(event) => setCode(event.target.value)}
        />
        <TextField
          label={t('courses.settings.term')}
          value={term}
          maxLength={40}
          onChange={(event) => setTerm(event.target.value)}
        />
      </div>
      <label className="block text-sm font-medium">
        {t('courses.settings.description')}
        <textarea
          className={`${SELECT} min-h-24`}
          value={description}
          maxLength={4000}
          onChange={(event) => setDescription(event.target.value)}
        />
      </label>
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">{t('courses.settings.status')}</legend>
        {STATUSES.map((value) => (
          <label key={value} className="flex items-start gap-2 text-sm">
            <input
              type="radio"
              name={`${ids}-status`}
              className="mt-1"
              checked={status === value}
              onChange={() => setStatus(value)}
            />
            <span>
              <span className="font-medium">{t(`courses.statuses.${value}`)}</span>
              <span className="block text-xs text-fg-muted">
                {t(`courses.settings.statusHints.${value}`)}
              </span>
            </span>
          </label>
        ))}
      </fieldset>
      {saved ? <Alert tone="success">{t('courses.common.saved')}</Alert> : null}
      {update.isError && !apiFieldError(update.error, 'title') ? (
        <Alert tone="error">{describeError(update.error, t)}</Alert>
      ) : null}
      <Button type="submit" disabled={update.isPending || title.trim() === ''}>
        {t('courses.common.save')}
      </Button>
    </form>
  );
}

function Teachers({ course }: { course: CourseDetail }) {
  const t = useT();
  const { addTeacher, removeTeacher } = useCourseActions(course.id);
  const candidates = useInstitutionTeachers(course.institution.id, true);
  const current = new Set(course.teachers.map((teacher) => teacher.id));
  const available = (candidates.data ?? []).filter((teacher) => !current.has(teacher.id));
  const [choice, setChoice] = useState('');
  const failure = addTeacher.error ?? removeTeacher.error;

  return (
    <section className="space-y-3 rounded-2xl border border-border p-4">
      <h3 className="text-lg font-semibold">{t('courses.settings.teachersTitle')}</h3>
      <ul className="space-y-2">
        {course.teachers.map((teacher) => (
          <li key={teacher.id} className="flex flex-wrap items-center justify-between gap-2">
            <span>{personName(teacher)}</span>
            <ConfirmButton
              label={t('courses.settings.removeTeacher')}
              accessibleLabel={`${t('courses.settings.removeTeacher')}: ${personName(teacher)}`}
              warning={t('courses.settings.removeTeacherConfirm')}
              variant="danger"
              disabled={course.teachers.length <= 1}
              pending={removeTeacher.isPending}
              onConfirm={() => removeTeacher.mutate(teacher.id)}
            />
          </li>
        ))}
      </ul>
      {failure ? <Alert tone="error">{describeError(failure, t)}</Alert> : null}
      {candidates.isSuccess && available.length === 0 ? (
        <p className="text-sm text-fg-muted">{t('courses.settings.noOtherTeachers')}</p>
      ) : null}
      {available.length > 0 ? (
        <div className="flex flex-wrap items-end gap-2">
          <label className="block text-sm font-medium">
            {t('courses.settings.chooseTeacher')}
            <select className={SELECT} value={choice} onChange={(e) => setChoice(e.target.value)}>
              <option value="" />
              {available.map((teacher) => (
                <option key={teacher.id} value={teacher.id}>
                  {personName(teacher)} · {teacher.email}
                </option>
              ))}
            </select>
          </label>
          <Button
            disabled={!choice || addTeacher.isPending}
            onClick={() => addTeacher.mutate(choice, { onSuccess: () => setChoice('') })}
          >
            {t('courses.settings.addTeacher')}
          </Button>
        </div>
      ) : null}
    </section>
  );
}

/** Pestaña «Ajustes»: datos y estado del curso, y profesorado. */
export function CourseSettings({ course }: { course: CourseDetail }) {
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <CourseForm course={course} />
      <Teachers course={course} />
    </div>
  );
}
