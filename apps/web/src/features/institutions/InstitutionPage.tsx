import type { Institution, InstitutionMember, InstitutionRole } from '@anatomy-lab/api-client';
import { type FormEvent, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';

import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { ConfirmButton } from '../../components/ui/ConfirmButton';
import { Spinner } from '../../components/ui/Spinner';
import { type TabOption, Tabs } from '../../components/ui/Tabs';
import { TextField } from '../../components/ui/TextField';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { useLocale, useT } from '../../i18n';
import { apiFieldError, describeError } from '../../utils/errors';
import { formatDate } from '../../utils/format';
import { SELECT } from '../courses/components/ItemForms';
import { coursePaths } from '../courses/paths';
import { courseMeta, percentText, personName } from '../courses/text';
import {
  MEMBERS_PAGE_SIZE,
  type MemberFilters,
  downloadInstitutionReport,
  useInstitution,
  useInstitutionCourses,
  useInstitutionInvitations,
  useInstitutionStatistics,
  useInvitationActions,
  useMemberActions,
  useMembers,
} from './api';

const ROLES: InstitutionRole[] = ['STUDENT', 'TEACHER', 'INSTITUTION_ADMIN'];
const TABS = ['members', 'invitations', 'courses', 'statistics'] as const;
type Tab = (typeof TABS)[number];
const TAB_PARAM = 'seccion';

function MemberRow({
  institution,
  member,
}: {
  institution: Institution;
  member: InstitutionMember;
}) {
  const t = useT();
  const locale = useLocale();
  const { setRoles, remove } = useMemberActions(institution.id);
  const [roles, setRolesDraft] = useState<InstitutionRole[]>(member.roles);
  const name = personName(member.user);
  const changed =
    roles.length !== member.roles.length || roles.some((role) => !member.roles.includes(role));
  const failure = setRoles.error ?? remove.error;
  return (
    <tr className="border-b border-border align-top">
      <td className="py-2 pr-3">
        <span className="font-medium">{name}</span>
        <span className="block text-xs text-fg-muted">{member.user.email}</span>
      </td>
      <td className="py-2 pr-3">
        <fieldset className="space-y-1">
          <legend className="sr-only">{t('courses.institution.members.rolesOf', { name })}</legend>
          {ROLES.map((role) => (
            <label key={role} className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={roles.includes(role)}
                onChange={() =>
                  setRolesDraft(
                    roles.includes(role)
                      ? roles.filter((entry) => entry !== role)
                      : [...roles, role],
                  )
                }
              />
              {t(`courses.institutionRoles.${role}`)}
            </label>
          ))}
        </fieldset>
        {changed ? (
          <Button
            className="mt-2"
            disabled={setRoles.isPending || roles.length === 0}
            aria-label={`${t('courses.institution.members.saveRoles')}: ${name}`}
            onClick={() => setRoles.mutate({ userId: member.user.id, roles })}
          >
            {t('courses.institution.members.saveRoles')}
          </Button>
        ) : null}
        {failure ? (
          <div className="mt-2">
            <Alert tone="error">{describeError(failure, t)}</Alert>
          </div>
        ) : null}
      </td>
      <td className="py-2 pr-3">{formatDate(locale, member.joined_at)}</td>
      <td className="py-2">
        <ConfirmButton
          label={t('courses.institution.members.remove')}
          accessibleLabel={`${t('courses.institution.members.remove')}: ${name}`}
          warning={t('courses.institution.members.removeConfirm')}
          variant="danger"
          pending={remove.isPending}
          onConfirm={() => remove.mutate(member.user.id)}
        />
      </td>
    </tr>
  );
}

function Members({ institution }: { institution: Institution }) {
  const t = useT();
  const [filters, setFilters] = useState<MemberFilters>({ role: '', search: '', page: 1 });
  const [search, setSearch] = useState('');
  const members = useMembers(institution.id, filters);
  const pages = members.data ? Math.max(1, Math.ceil(members.data.count / MEMBERS_PAGE_SIZE)) : 1;

  function submit(event: FormEvent) {
    event.preventDefault();
    setFilters({ ...filters, search: search.trim(), page: 1 });
  }

  return (
    <div className="space-y-4">
      <form onSubmit={submit} className="flex flex-wrap items-end gap-3">
        <TextField
          label={t('courses.institution.members.search')}
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        <label className="block text-sm font-medium">
          {t('courses.institution.members.role')}
          <select
            className={SELECT}
            value={filters.role}
            onChange={(event) =>
              setFilters({ ...filters, role: event.target.value as InstitutionRole | '', page: 1 })
            }
          >
            <option value="">{t('courses.institution.members.allRoles')}</option>
            {ROLES.map((role) => (
              <option key={role} value={role}>
                {t(`courses.institutionRoles.${role}`)}
              </option>
            ))}
          </select>
        </label>
        <Button type="submit" variant="secondary">
          {t('courses.institution.members.search')}
        </Button>
      </form>
      {members.isPending ? <Spinner label={t('common.loading')} /> : null}
      {members.isError ? <Alert tone="error">{describeError(members.error, t)}</Alert> : null}
      {members.data ? (
        <>
          <p className="text-sm text-fg-muted">
            {t('courses.institution.members.total', { count: members.data.count })}
          </p>
          {members.data.results.length === 0 ? (
            <p className="text-sm text-fg-muted">{t('courses.institution.members.empty')}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[40rem] text-left text-sm">
                <thead className="border-b border-border text-fg-muted">
                  <tr>
                    <th className="py-2 pr-3 font-medium">{t('courses.students.name')}</th>
                    <th className="py-2 pr-3 font-medium">
                      {t('courses.institution.members.role')}
                    </th>
                    <th className="py-2 pr-3 font-medium">{t('courses.students.joined')}</th>
                    <th className="py-2 font-medium">{t('courses.students.actions')}</th>
                  </tr>
                </thead>
                <tbody>
                  {members.data.results.map((member) => (
                    <MemberRow
                      key={`${member.user.id}-${member.roles.join(',')}`}
                      institution={institution}
                      member={member}
                    />
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {pages > 1 ? (
            <nav
              className="flex items-center gap-3 text-sm"
              aria-label={t('courses.institution.tabs.members')}
            >
              <Button
                variant="secondary"
                disabled={filters.page <= 1}
                onClick={() => setFilters({ ...filters, page: filters.page - 1 })}
              >
                {t('courses.institution.members.previous')}
              </Button>
              <span>{t('courses.institution.members.page', { page: filters.page, pages })}</span>
              <Button
                variant="secondary"
                disabled={filters.page >= pages}
                onClick={() => setFilters({ ...filters, page: filters.page + 1 })}
              >
                {t('courses.institution.members.next')}
              </Button>
            </nav>
          ) : null}
        </>
      ) : null}
    </div>
  );
}

function Invitations({ institution }: { institution: Institution }) {
  const t = useT();
  const locale = useLocale();
  const invitations = useInstitutionInvitations(institution.id);
  const { invite, revoke } = useInvitationActions(institution.id);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<InstitutionRole>('STUDENT');
  const [sent, setSent] = useState('');

  function submit(event: FormEvent) {
    event.preventDefault();
    setSent('');
    invite.mutate(
      { email, role },
      {
        onSuccess: (invitation) => {
          setSent(t('courses.institution.invitations.sent', { email: invitation.email }));
          setEmail('');
        },
      },
    );
  }

  const emailError = apiFieldError(invite.error, 'email');
  return (
    <div className="space-y-6">
      <form onSubmit={submit} className="space-y-3 rounded-2xl border border-border p-4">
        <h3 className="text-lg font-semibold">{t('courses.institution.invitations.title')}</h3>
        <p className="text-sm text-fg-muted">{t('courses.institution.invitations.hint')}</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <TextField
            label={t('courses.institution.invitations.email')}
            type="email"
            value={email}
            required
            error={emailError}
            onChange={(event) => setEmail(event.target.value)}
          />
          <label className="block text-sm font-medium">
            {t('courses.institution.invitations.role')}
            <select
              className={SELECT}
              value={role}
              onChange={(event) => setRole(event.target.value as InstitutionRole)}
            >
              {ROLES.map((value) => (
                <option key={value} value={value}>
                  {t(`courses.institutionRoles.${value}`)}
                </option>
              ))}
            </select>
          </label>
        </div>
        {sent ? <Alert tone="success">{sent}</Alert> : null}
        {invite.isError && !emailError ? (
          <Alert tone="error">{describeError(invite.error, t)}</Alert>
        ) : null}
        <Button type="submit" disabled={invite.isPending || email.trim() === ''}>
          {t('courses.institution.invitations.submit')}
        </Button>
      </form>
      <section className="space-y-3">
        <h3 className="text-lg font-semibold">{t('courses.institution.invitations.listTitle')}</h3>
        {revoke.isError ? <Alert tone="error">{describeError(revoke.error, t)}</Alert> : null}
        {invitations.isPending ? <Spinner label={t('common.loading')} /> : null}
        {invitations.isError ? (
          <Alert tone="error">{describeError(invitations.error, t)}</Alert>
        ) : null}
        {invitations.data?.length === 0 ? (
          <p className="text-sm text-fg-muted">{t('courses.institution.invitations.empty')}</p>
        ) : null}
        <ul className="space-y-2">
          {invitations.data?.map((invitation) => (
            <li
              key={invitation.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border p-3 text-sm"
            >
              <span>
                <span className="font-medium">{invitation.email}</span> ·{' '}
                {t(`courses.institutionRoles.${invitation.role}`)} ·{' '}
                {t(`courses.institution.invitations.statuses.${invitation.status}`)}
                {invitation.status === 'PENDING'
                  ? ` · ${t('courses.institution.invitations.expires', {
                      date: formatDate(locale, invitation.expires_at),
                    })}`
                  : ''}
              </span>
              {invitation.status === 'PENDING' ? (
                <Button
                  variant="danger"
                  disabled={revoke.isPending}
                  aria-label={`${t('courses.institution.invitations.revoke')}: ${invitation.email}`}
                  onClick={() => revoke.mutate(invitation.id)}
                >
                  {t('courses.institution.invitations.revoke')}
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function Courses({ institution }: { institution: Institution }) {
  const t = useT();
  const courses = useInstitutionCourses(institution.id);
  return (
    <div className="space-y-3">
      {courses.isPending ? <Spinner label={t('common.loading')} /> : null}
      {courses.isError ? <Alert tone="error">{describeError(courses.error, t)}</Alert> : null}
      {courses.data?.length === 0 ? (
        <p className="text-sm text-fg-muted">{t('courses.institution.courses.empty')}</p>
      ) : null}
      <ul className="grid gap-3 md:grid-cols-2">
        {courses.data?.map((course) => (
          <li key={course.id} className="space-y-1 rounded-2xl border border-border p-4">
            <h3 className="font-semibold">
              <Link to={coursePaths.course(course.id)} className="hover:underline">
                {course.title}
              </Link>
            </h3>
            <p className="text-sm text-fg-muted">{courseMeta(course, t)}</p>
            <p className="text-xs text-fg-muted">
              {[
                t('courses.common.teachers', { count: course.counts.teachers }),
                t('courses.common.students', { count: course.counts.students }),
                t('courses.common.items', { count: course.counts.items }),
              ].join(' · ')}
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Statistics({ institution }: { institution: Institution }) {
  const t = useT();
  const locale = useLocale();
  const statistics = useInstitutionStatistics(institution.id);
  const data = statistics.data;
  const percent = (value: number | null) =>
    value == null ? t('courses.institution.statistics.noData') : percentText(value, locale, t);
  return (
    <div className="space-y-6">
      <p className="text-sm text-fg-muted">{t('courses.institution.statistics.privacy')}</p>
      <ReportDownload institution={institution} />
      {statistics.isPending ? <Spinner label={t('common.loading')} /> : null}
      {statistics.isError ? <Alert tone="error">{describeError(statistics.error, t)}</Alert> : null}
      {data ? (
        <>
          <div className="grid gap-4 md:grid-cols-2">
            <section className="space-y-2 rounded-2xl border border-border p-4">
              <h3 className="font-semibold">{t('courses.institution.statistics.members')}</h3>
              <dl className="space-y-1 text-sm">
                {ROLES.map((role) => (
                  <div key={role} className="flex justify-between gap-3">
                    <dt>{t(`courses.institutionRoles.${role}`)}</dt>
                    <dd className="font-medium">{data.members[role]}</dd>
                  </div>
                ))}
              </dl>
            </section>
            <section className="space-y-2 rounded-2xl border border-border p-4">
              <h3 className="font-semibold">{t('courses.institution.statistics.courses')}</h3>
              <dl className="space-y-1 text-sm">
                {(['DRAFT', 'ACTIVE', 'ARCHIVED'] as const).map((status) => (
                  <div key={status} className="flex justify-between gap-3">
                    <dt>{t(`courses.statuses.${status}`)}</dt>
                    <dd className="font-medium">{data.courses[status]}</dd>
                  </div>
                ))}
              </dl>
            </section>
          </div>
          <dl className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-2xl border border-border p-4">
              <dt className="text-sm text-fg-muted">
                {t('courses.institution.statistics.enrolled')}
              </dt>
              <dd className="text-2xl font-bold">{data.students_enrolled}</dd>
            </div>
            <div className="rounded-2xl border border-border p-4">
              <dt className="text-sm text-fg-muted">
                {t('courses.institution.statistics.active', { days: data.active_days })}
              </dt>
              <dd className="text-2xl font-bold">{data.students_active}</dd>
            </div>
          </dl>
          <section className="space-y-2">
            <h3 className="font-semibold">{t('courses.institution.statistics.perCourse')}</h3>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[36rem] text-left text-sm">
                <thead className="border-b border-border text-fg-muted">
                  <tr>
                    <th className="py-2 pr-3 font-medium">
                      {t('courses.institution.statistics.course')}
                    </th>
                    <th className="py-2 pr-3 font-medium">{t('courses.settings.status')}</th>
                    <th className="py-2 pr-3 font-medium">{t('courses.students.studentsTitle')}</th>
                    <th className="py-2 pr-3 font-medium">
                      {t('courses.institution.statistics.completion')}
                    </th>
                    <th className="py-2 font-medium">
                      {t('courses.institution.statistics.average')}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {data.per_course.map((row) => (
                    <tr key={row.id} className="border-b border-border">
                      <td className="py-2 pr-3">{row.title}</td>
                      <td className="py-2 pr-3">{t(`courses.statuses.${row.status}`)}</td>
                      <td className="py-2 pr-3">{row.students}</td>
                      <td className="py-2 pr-3">{percent(row.completion)}</td>
                      <td className="py-2">{percent(row.average_score)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      ) : null}
    </div>
  );
}

function LicensePanel({ institution }: { institution: Institution }) {
  const t = useT();
  const locale = useLocale();
  const license = institution.license;
  if (!institution.licensed) {
    return <Alert tone="info">{t('billing.institution.readOnly')}</Alert>;
  }
  if (!license) return null;
  const period = [
    t('billing.institution.current', { start: formatDate(locale, license.starts_on) }),
    license.ends_on
      ? t('billing.institution.until', { end: formatDate(locale, license.ends_on) })
      : t('billing.institution.noEnd'),
  ].join(' ');
  return (
    <section
      aria-label={t('billing.institution.title')}
      className="space-y-1 rounded-2xl border border-border p-4 text-sm"
    >
      <h2 className="font-semibold">{t('billing.institution.title')}</h2>
      <p>{period}</p>
      <p>
        {license.max_students === null
          ? t('billing.institution.studentsUnlimited', { used: license.students })
          : t('billing.institution.students', {
              used: license.students,
              max: license.max_students,
            })}
        {' · '}
        {license.max_teachers === null
          ? t('billing.institution.teachersUnlimited', { used: license.teachers })
          : t('billing.institution.teachers', {
              used: license.teachers,
              max: license.max_teachers,
            })}
      </p>
      {license.includes_plus ? (
        <p className="text-fg-muted">{t('billing.institution.includesPlus')}</p>
      ) : null}
    </section>
  );
}

function ReportDownload({ institution }: { institution: Institution }) {
  const t = useT();
  const [downloading, setDownloading] = useState(false);
  const [failure, setFailure] = useState<unknown>(null);

  async function download() {
    setDownloading(true);
    setFailure(null);
    try {
      await downloadInstitutionReport(institution.id);
    } catch (error) {
      setFailure(error);
    } finally {
      setDownloading(false);
    }
  }

  return (
    <div className="space-y-2">
      <Button variant="secondary" disabled={downloading} onClick={() => void download()}>
        {t('billing.institution.report')}
      </Button>
      <p className="text-xs text-fg-muted">{t('billing.institution.reportHint')}</p>
      {failure ? <Alert tone="error">{describeError(failure, t)}</Alert> : null}
    </div>
  );
}

/** Administración de una institución (/app/institutions/:id): sección 12, administración. */
export function InstitutionPage() {
  const t = useT();
  const { institutionId = '' } = useParams();
  const institution = useInstitution(institutionId);
  useDocumentTitle(institution.data?.name ?? t('courses.home.administration'));
  const [params, setParams] = useSearchParams();
  const requested = params.get(TAB_PARAM) as Tab | null;
  const tab: Tab = requested && TABS.includes(requested) ? requested : 'members';
  const tabs: TabOption<Tab>[] = TABS.map((value) => ({
    value,
    label: t(`courses.institution.tabs.${value}`),
  }));
  const data = institution.data;
  const isAdmin = Boolean(data?.my_roles.includes('INSTITUTION_ADMIN'));

  return (
    <section className="mx-auto w-full max-w-6xl space-y-6 px-4 py-10">
      <Link to={coursePaths.home} className="text-sm font-medium text-brand hover:underline">
        ← {t('courses.course.back')}
      </Link>
      {institution.isPending ? <Spinner label={t('common.loading')} /> : null}
      {institution.isError ? (
        <Alert tone="error">
          {t('courses.institution.loadError')} {describeError(institution.error, t)}
        </Alert>
      ) : null}
      {data ? (
        <>
          <header className="space-y-1">
            <p className="text-sm font-medium text-brand">{t('courses.home.administration')}</p>
            <h1 className="text-3xl font-bold tracking-tight">{data.name}</h1>
            {data.email_domains.length > 0 ? (
              <p className="text-sm text-fg-muted">
                {t('courses.institution.domains', { domains: data.email_domains.join(', ') })}
              </p>
            ) : null}
          </header>
          {isAdmin ? <LicensePanel institution={data} /> : null}
          {isAdmin ? (
            <Tabs
              label={t('courses.institution.tabsLabel')}
              tabs={tabs}
              selected={tab}
              onSelect={(value) => setParams({ [TAB_PARAM]: value }, { replace: true })}
            >
              {tab === 'members' ? <Members institution={data} /> : null}
              {tab === 'invitations' ? <Invitations institution={data} /> : null}
              {tab === 'courses' ? <Courses institution={data} /> : null}
              {tab === 'statistics' ? <Statistics institution={data} /> : null}
            </Tabs>
          ) : (
            <Alert tone="info">{t('courses.institution.adminOnly')}</Alert>
          )}
        </>
      ) : null}
    </section>
  );
}
