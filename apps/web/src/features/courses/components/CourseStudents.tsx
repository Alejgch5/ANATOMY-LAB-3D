import type { CourseDetail, CourseGroup } from '@anatomy-lab/api-client';
import { type FormEvent, useState } from 'react';

import { Alert } from '../../../components/ui/Alert';
import { Button } from '../../../components/ui/Button';
import { ConfirmButton } from '../../../components/ui/ConfirmButton';
import { Spinner } from '../../../components/ui/Spinner';
import { TextField } from '../../../components/ui/TextField';
import { useLocale, useT } from '../../../i18n';
import { apiFieldError, describeError } from '../../../utils/errors';
import { formatDate } from '../../../utils/format';
import { useCourseActions, useCourseStudents } from '../api';
import { personName } from '../text';
import { GroupFilter } from './GroupFilter';
import { SELECT } from './ItemForms';

function JoinCode({ course }: { course: CourseDetail }) {
  const t = useT();
  const { update, regenerateCode } = useCourseActions(course.id);
  return (
    <section className="space-y-3 rounded-2xl border border-border p-4">
      <h3 className="text-lg font-semibold">{t('courses.students.joinCodeTitle')}</h3>
      <p className="text-sm text-fg-muted">{t('courses.students.joinCodeHint')}</p>
      <p
        className="font-mono text-3xl font-bold tracking-[0.3em]"
        data-testid="join-code"
        aria-label={`${t('courses.students.joinCodeTitle')}: ${course.join_code ?? ''}`}
      >
        {course.join_code}
      </p>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={course.join_enabled}
          disabled={update.isPending}
          onChange={(event) => update.mutate({ join_enabled: event.target.checked })}
        />
        {t('courses.students.joinEnabled')}
      </label>
      <ConfirmButton
        label={t('courses.students.regenerate')}
        warning={t('courses.students.regenerateConfirm')}
        pending={regenerateCode.isPending}
        onConfirm={() => regenerateCode.mutate()}
      />
      {update.isError || regenerateCode.isError ? (
        <Alert tone="error">{describeError(update.error ?? regenerateCode.error, t)}</Alert>
      ) : null}
    </section>
  );
}

function GroupRow({ course, group }: { course: CourseDetail; group: CourseGroup }) {
  const t = useT();
  const { renameGroup, deleteGroup } = useCourseActions(course.id);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(group.name);
  function submit(event: FormEvent) {
    event.preventDefault();
    renameGroup.mutate({ groupId: group.id, name }, { onSuccess: () => setEditing(false) });
  }
  return (
    <li className="flex flex-col gap-2 rounded-xl border border-border p-3">
      {editing ? (
        <form onSubmit={submit} className="flex flex-wrap items-end gap-2">
          <TextField
            label={t('courses.students.groupName')}
            value={name}
            required
            maxLength={80}
            error={apiFieldError(renameGroup.error, 'name')}
            onChange={(event) => setName(event.target.value)}
          />
          <Button type="submit" disabled={renameGroup.isPending || name.trim() === ''}>
            {t('courses.common.save')}
          </Button>
          <Button variant="ghost" onClick={() => setEditing(false)}>
            {t('courses.common.cancel')}
          </Button>
        </form>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p>
            <span className="font-medium">{group.name}</span>{' '}
            <span className="text-sm text-fg-muted">
              · {t('courses.common.students', { count: group.student_count })}
            </span>
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              aria-label={`${t('courses.students.renameGroup')}: ${group.name}`}
              onClick={() => setEditing(true)}
            >
              {t('courses.students.renameGroup')}
            </Button>
            <ConfirmButton
              label={t('courses.common.delete')}
              accessibleLabel={`${t('courses.students.deleteGroup')}: ${group.name}`}
              warning={t('courses.students.deleteGroupConfirm')}
              variant="danger"
              pending={deleteGroup.isPending}
              onConfirm={() => deleteGroup.mutate(group.id)}
            />
          </div>
        </div>
      )}
      {deleteGroup.isError ? (
        <Alert tone="error">{describeError(deleteGroup.error, t)}</Alert>
      ) : null}
    </li>
  );
}

function Groups({ course }: { course: CourseDetail }) {
  const t = useT();
  const { createGroup } = useCourseActions(course.id);
  const [name, setName] = useState('');
  function submit(event: FormEvent) {
    event.preventDefault();
    createGroup.mutate(name, { onSuccess: () => setName('') });
  }
  return (
    <section className="space-y-3 rounded-2xl border border-border p-4">
      <h3 className="text-lg font-semibold">{t('courses.students.groupsTitle')}</h3>
      {course.groups.length === 0 ? (
        <p className="text-sm text-fg-muted">{t('courses.students.groupsEmpty')}</p>
      ) : (
        <ul className="space-y-2">
          {course.groups.map((group) => (
            <GroupRow key={group.id} course={course} group={group} />
          ))}
        </ul>
      )}
      <form onSubmit={submit} className="flex flex-wrap items-end gap-2">
        <TextField
          label={t('courses.students.groupName')}
          value={name}
          maxLength={80}
          error={apiFieldError(createGroup.error, 'name')}
          onChange={(event) => setName(event.target.value)}
        />
        <Button type="submit" disabled={createGroup.isPending || name.trim() === ''}>
          {t('courses.students.addGroup')}
        </Button>
      </form>
    </section>
  );
}

function Students({ course }: { course: CourseDetail }) {
  const t = useT();
  const locale = useLocale();
  const [group, setGroup] = useState('');
  const students = useCourseStudents(course.id, group);
  const { setStudentGroup, removeStudent } = useCourseActions(course.id);
  const failure = setStudentGroup.error ?? removeStudent.error;
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h3 className="text-lg font-semibold">{t('courses.students.studentsTitle')}</h3>
        <GroupFilter groups={course.groups} value={group} onChange={setGroup} />
      </div>
      {failure ? <Alert tone="error">{describeError(failure, t)}</Alert> : null}
      {students.isPending ? <Spinner label={t('common.loading')} /> : null}
      {students.isError ? <Alert tone="error">{describeError(students.error, t)}</Alert> : null}
      {students.data?.length === 0 ? (
        <p className="text-sm text-fg-muted">{t('courses.students.empty')}</p>
      ) : null}
      {students.data && students.data.length > 0 ? (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[40rem] text-left text-sm">
            <thead className="border-b border-border text-fg-muted">
              <tr>
                <th className="py-2 pr-3 font-medium">{t('courses.students.name')}</th>
                <th className="py-2 pr-3 font-medium">{t('courses.students.email')}</th>
                <th className="py-2 pr-3 font-medium">{t('courses.common.group')}</th>
                <th className="py-2 pr-3 font-medium">{t('courses.students.joined')}</th>
                <th className="py-2 font-medium">{t('courses.students.actions')}</th>
              </tr>
            </thead>
            <tbody>
              {students.data.map((student) => {
                const name = personName(student.user);
                return (
                  <tr key={student.user.id} className="border-b border-border align-top">
                    <td className="py-2 pr-3">{name}</td>
                    <td className="py-2 pr-3">{student.user.email}</td>
                    <td className="py-2 pr-3">
                      <select
                        className={SELECT}
                        aria-label={t('courses.students.groupOf', { name })}
                        value={student.group?.id ?? ''}
                        disabled={setStudentGroup.isPending}
                        onChange={(event) =>
                          setStudentGroup.mutate({
                            userId: student.user.id,
                            group: event.target.value || null,
                          })
                        }
                      >
                        <option value="">{t('courses.common.noGroup')}</option>
                        {course.groups.map((entry) => (
                          <option key={entry.id} value={entry.id}>
                            {entry.name}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-2 pr-3">{formatDate(locale, student.joined_at)}</td>
                    <td className="py-2">
                      <ConfirmButton
                        label={t('courses.students.remove')}
                        accessibleLabel={`${t('courses.students.remove')}: ${name}`}
                        warning={t('courses.students.removeConfirm')}
                        variant="danger"
                        pending={removeStudent.isPending}
                        onConfirm={() => removeStudent.mutate(student.user.id)}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : null}
    </section>
  );
}

/** Pestaña «Estudiantes y grupos»: código para entrar, grupos y estudiantes. */
export function CourseStudents({ course }: { course: CourseDetail }) {
  return (
    <div className="space-y-6">
      <div className="grid gap-6 md:grid-cols-2">
        <JoinCode course={course} />
        <Groups course={course} />
      </div>
      <Students course={course} />
    </div>
  );
}
