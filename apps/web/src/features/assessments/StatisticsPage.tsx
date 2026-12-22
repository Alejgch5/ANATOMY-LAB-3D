import type { AssessmentStatistics, AttemptSummary } from '@anatomy-lab/api-client';
import type { ReactNode } from 'react';
import { Link } from 'react-router';

import { Alert } from '../../components/ui/Alert';
import { Spinner } from '../../components/ui/Spinner';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { type Locale, useLocale, useT } from '../../i18n';
import { describeError } from '../../utils/errors';
import { formatDate, formatDateTime, formatNumber } from '../../utils/format';
import { atlasPaths } from '../atlas/paths';
import { PlusLocked } from '../billing/components/PlusLock';
import { localName } from '../atlas/text';
import { useAssessmentStatistics, useAttempts } from './api';
import { assessmentPaths } from './paths';
import { percent } from './text';

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="text-xl font-semibold">{title}</h2>
      {children}
    </section>
  );
}

interface Row {
  key: string;
  label: string;
  answered: number;
  correct: number;
}

/** Aciertos por grupo, con la barra como apoyo visual (el texto dice lo mismo). */
function RateTable({ rows }: { rows: Row[] }) {
  const t = useT();
  const locale = useLocale();
  return (
    <ul className="divide-y divide-border rounded-xl border border-border">
      {rows.map((row) => {
        const value = percent(row.correct, row.answered);
        return (
          <li key={row.key} className="space-y-1 p-3 text-sm">
            <div className="flex flex-wrap justify-between gap-2">
              <span className="font-medium">{row.label}</span>
              <span className="text-fg-muted">
                {t('assessments.statistics.rate', {
                  correct: row.correct,
                  answered: row.answered,
                  percent: formatNumber(locale, value),
                })}
              </span>
            </div>
            <div className="h-1.5 rounded-full bg-surface-muted" aria-hidden="true">
              <div className="h-1.5 rounded-full bg-brand" style={{ width: `${value}%` }} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function attemptTitle(entry: AttemptSummary, locale: Locale, practice: string): string {
  if (entry.assessment) return localName(entry.assessment.title, locale);
  return entry.case ? localName(entry.case.title, locale) : practice;
}

function AttemptList({ attempts }: { attempts: AttemptSummary[] }) {
  const t = useT();
  const locale = useLocale();
  return (
    <ul className="divide-y divide-border rounded-xl border border-border">
      {attempts.map((entry) => (
        <li
          key={entry.id}
          className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm"
        >
          <span>
            <span className="font-medium">
              {attemptTitle(entry, locale, t('assessments.attempt.practiceTitle'))}
            </span>{' '}
            <span className="text-fg-muted">
              · {t(`assessments.modes.${entry.mode}`)} · {formatDateTime(locale, entry.started_at)}
            </span>
          </span>
          <span className="flex items-center gap-3">
            <span className="text-fg-muted">
              {entry.score_percent === null
                ? t(`assessments.statuses.${entry.status}`)
                : t('assessments.results.percent', {
                    count: formatNumber(locale, entry.score_percent),
                  })}
            </span>
            <Link to={assessmentPaths.attempt(entry.id)} className="text-brand hover:underline">
              {entry.status === 'IN_PROGRESS'
                ? t('assessments.statistics.resume')
                : t('assessments.statistics.open')}
            </Link>
          </span>
        </li>
      ))}
    </ul>
  );
}

function Summary({ data }: { data: AssessmentStatistics }) {
  const t = useT();
  const locale = useLocale();
  const tiles = [
    [t('assessments.statistics.answered'), String(data.answered)],
    [
      t('assessments.statistics.accuracy'),
      data.accuracy_percent === null
        ? '—'
        : t('assessments.results.percent', {
            count: formatNumber(locale, data.accuracy_percent),
          }),
    ],
    [t('assessments.statistics.mastered'), String(data.mastery.mastered)],
    [t('assessments.statistics.attempts'), String(data.attempts.finished + data.attempts.expired)],
  ];
  return (
    <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {tiles.map(([label, value]) => (
        <div key={label} className="rounded-xl border border-border p-4">
          <dt className="text-sm text-fg-muted">{label}</dt>
          <dd className="text-2xl font-bold">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Resultados y estadísticas del usuario (/evaluations/statistics): solo sus propios datos. */
export function StatisticsPage() {
  const t = useT();
  const locale = useLocale();
  useDocumentTitle(t('assessments.statistics.title'));
  const statistics = useAssessmentStatistics();
  const attempts = useAttempts();

  if (statistics.isError) {
    return (
      <section className="mx-auto w-full max-w-5xl px-4 py-10">
        <Alert tone="error">
          {t('assessments.statistics.loadError')} {describeError(statistics.error, t)}
        </Alert>
      </section>
    );
  }
  if (!statistics.data) {
    return (
      <section className="mx-auto w-full max-w-5xl px-4 py-10">
        <Spinner label={t('common.loading')} />
      </section>
    );
  }
  const data = statistics.data;
  const inProgress = (attempts.data ?? []).filter((entry) => entry.status === 'IN_PROGRESS');
  const finished = (attempts.data ?? []).filter((entry) => entry.status !== 'IN_PROGRESS');

  return (
    <section className="mx-auto w-full max-w-5xl space-y-8 px-4 py-10">
      <header className="space-y-2">
        <Link to={assessmentPaths.home} className="text-sm text-brand hover:underline">
          {t('assessments.results.back')}
        </Link>
        <h1 className="text-3xl font-bold">{t('assessments.statistics.title')}</h1>
        <p className="text-fg-muted">{t('assessments.statistics.description')}</p>
      </header>

      <Summary data={data} />
      <p className="text-xs text-fg-muted">{t('assessments.statistics.masteryHint')}</p>

      {inProgress.length > 0 ? (
        <Section title={t('assessments.statistics.inProgress')}>
          <AttemptList attempts={inProgress} />
        </Section>
      ) : null}

      {data.answered === 0 ? (
        <p className="text-sm text-fg-muted">{t('assessments.statistics.empty')}</p>
      ) : (
        <>
          <Section title={t('assessments.statistics.byKind')}>
            <RateTable
              rows={data.by_kind.map((row) => ({
                key: row.key,
                label: t(`assessments.kinds.${row.key}`),
                answered: row.answered,
                correct: row.correct,
              }))}
            />
          </Section>
          {data.advanced_locked ? (
            <PlusLocked message={t('billing.locked.statistics')} />
          ) : (
            <>
              <div className="grid gap-8 lg:grid-cols-2">
                <Section title={t('assessments.statistics.bySystem')}>
                  <RateTable
                    rows={data.by_system.map((row) => ({
                      key: row.key,
                      label: localName(row.name, locale),
                      answered: row.answered,
                      correct: row.correct,
                    }))}
                  />
                </Section>
                <Section title={t('assessments.statistics.byRegion')}>
                  <RateTable
                    rows={data.by_region.map((row) => ({
                      key: row.key,
                      label: localName(row.name, locale),
                      answered: row.answered,
                      correct: row.correct,
                    }))}
                  />
                </Section>
              </div>
              <Section title={t('assessments.statistics.errors')}>
                {data.frequent_errors.length === 0 ? (
                  <p className="text-sm text-fg-muted">{t('assessments.statistics.noErrors')}</p>
                ) : (
                  <ul className="divide-y divide-border rounded-xl border border-border">
                    {data.frequent_errors.map((row) => (
                      <li
                        key={row.structure.id}
                        className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm"
                      >
                        <Link
                          to={atlasPaths.structure(row.structure.id)}
                          className="font-medium text-brand hover:underline"
                        >
                          {localName(row.structure.name, locale) || row.structure.code}
                        </Link>
                        <span className="text-fg-muted">
                          {t('assessments.statistics.errorsCount', { count: row.errors })} ·{' '}
                          {formatDate(locale, row.last_error_at)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </Section>
            </>
          )}
        </>
      )}

      {finished.length > 0 ? (
        <Section title={t('assessments.statistics.history')}>
          <AttemptList attempts={finished} />
        </Section>
      ) : null}
    </section>
  );
}
