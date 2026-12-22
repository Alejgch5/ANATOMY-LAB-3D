import type { ActivityProgress, LearningKind } from '@anatomy-lab/api-client';
import type { ReactNode } from 'react';
import { Link } from 'react-router';

import { Alert } from '../../components/ui/Alert';
import { buttonClasses } from '../../components/ui/buttonStyles';
import { Spinner } from '../../components/ui/Spinner';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { useLocale, useT } from '../../i18n';
import { describeError } from '../../utils/errors';
import { formatDate } from '../../utils/format';
import { atlasPaths } from '../atlas/paths';
import { localName } from '../atlas/text';
import { useProgressDashboard, useProgressHistory, useStructureProgress } from './api';
import { ActivityCard } from './components/ActivityCard';
import { ProgressStatus } from './components/ProgressStatus';
import { guidePath, learningPaths } from './paths';

// El progreso es de las actividades con pasos; los casos clínicos cuentan en el laboratorio.
const KINDS: Exclude<LearningKind, 'CASE'>[] = ['LESSON', 'TOUR', 'DISSECTION'];

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="text-xl font-semibold">{title}</h2>
      {children}
    </section>
  );
}

/** Enlace para seguir una actividad: al visor en el paso guardado, o a su página. */
function continueLink(entry: ActivityProgress): string | null {
  const item = entry.item;
  if (!item) return null;
  return item.asset
    ? guidePath(item.asset.id, item.kind, item.slug, entry.position)
    : learningPaths.activity(item.kind, item.slug);
}

/** Progreso del usuario (/app/progress): solo sus propios datos (ADR 0031). */
export function ProgressPage() {
  const t = useT();
  const locale = useLocale();
  useDocumentTitle(t('learning.progress.title'));
  const dashboard = useProgressDashboard();
  const history = useProgressHistory();
  const structures = useStructureProgress();

  if (dashboard.isError) {
    return (
      <section className="mx-auto w-full max-w-5xl px-4 py-10">
        <Alert tone="error">
          {t('learning.progress.loadError')} {describeError(dashboard.error, t)}
        </Alert>
      </section>
    );
  }
  if (!dashboard.data) {
    return (
      <section className="mx-auto w-full max-w-5xl px-4 py-10">
        <Spinner label={t('common.loading')} />
      </section>
    );
  }
  const data = dashboard.data;

  return (
    <section className="mx-auto w-full max-w-5xl space-y-10 px-4 py-10">
      <header className="space-y-2">
        <h1 className="text-3xl font-bold tracking-tight">{t('learning.progress.title')}</h1>
        <p className="text-fg-muted">{t('learning.progress.description')}</p>
      </header>

      <Section title={t('learning.progress.totals')}>
        <ul className="grid gap-4 sm:grid-cols-3">
          {KINDS.map((kind) => {
            const totals = data.totals[kind];
            return (
              <li key={kind} className="rounded-xl border border-border bg-surface-raised p-4">
                <p className="font-semibold">{t(`learning.kindsPlural.${kind}`)}</p>
                <p className="text-2xl font-bold">
                  {totals.completed}
                  <span className="text-base font-normal text-fg-muted"> / {totals.available}</span>
                </p>
                <p className="text-xs text-fg-muted">
                  {t('learning.progress.completedCount', { count: totals.completed })} ·{' '}
                  {t('learning.progress.inProgress', { count: totals.in_progress })} ·{' '}
                  {t('learning.progress.available', { count: totals.available })}
                </p>
              </li>
            );
          })}
        </ul>
        <dl className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-border p-4">
            <dt className="text-sm text-fg-muted">{t('learning.progress.structuresSeen')}</dt>
            <dd className="text-2xl font-bold">{data.structures.seen}</dd>
          </div>
          <div className="rounded-xl border border-border p-4">
            <dt className="text-sm text-fg-muted">{t('learning.progress.structuresStudied')}</dt>
            <dd className="text-2xl font-bold">{data.structures.studied}</dd>
          </div>
          <div className="rounded-xl border border-border p-4">
            <dt className="text-sm text-fg-muted">{t('learning.progress.structuresMastered')}</dt>
            <dd className="text-2xl font-bold">{data.structures.mastered}</dd>
          </div>
        </dl>
        <p className="text-xs text-fg-muted">{t('learning.progress.structuresHint')}</p>
      </Section>

      {data.continue.length > 0 ? (
        <Section title={t('learning.progress.continue')}>
          <ul className="space-y-2">
            {data.continue.map((entry) => {
              const link = continueLink(entry);
              return entry.item && link ? (
                <li
                  key={entry.item.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border p-4"
                >
                  <div className="space-y-1">
                    <p className="font-medium">{localName(entry.item.title, locale)}</p>
                    <ProgressStatus progress={entry} />
                  </div>
                  <Link to={link} className={buttonClasses('primary')}>
                    {t('learning.progress.continue')}
                    <span className="sr-only">: {localName(entry.item.title, locale)}</span>
                  </Link>
                </li>
              ) : null;
            })}
          </ul>
        </Section>
      ) : null}

      {data.recommendations.length > 0 ? (
        <Section title={t('learning.progress.recommendations')}>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {data.recommendations.map((entry) => (
              <li key={entry.item.id}>
                <ActivityCard
                  item={entry.item}
                  note={t(`learning.progress.reasons.${entry.reason}`)}
                />
              </li>
            ))}
          </ul>
        </Section>
      ) : null}

      {data.recent.length > 0 ? (
        <Section title={t('learning.progress.recent')}>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {data.recent.map((entry) =>
              entry.item ? (
                <li key={entry.item.id}>
                  <ActivityCard item={entry.item} progress={entry} />
                </li>
              ) : null,
            )}
          </ul>
        </Section>
      ) : null}

      <Section title={t('learning.progress.structures')}>
        {structures.data && structures.data.length > 0 ? (
          <ul className="divide-y divide-border rounded-xl border border-border">
            {structures.data.map((entry) => (
              <li
                key={entry.structure.id}
                className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm"
              >
                <Link
                  to={atlasPaths.structure(entry.structure.id)}
                  className="font-medium text-brand hover:underline"
                >
                  {localName(entry.structure.name, locale) || entry.structure.code}
                </Link>
                <span className="text-xs text-fg-muted">
                  {t(`learning.progress.levels.${entry.level}`)}
                  {entry.level === 'STUDIED'
                    ? ` · ${t('learning.progress.timesStudied', { count: entry.times_studied })}`
                    : ''}{' '}
                  · {formatDate(locale, entry.last_seen_at)}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-fg-muted">{t('learning.progress.empty')}</p>
        )}
      </Section>

      <Section title={t('learning.progress.history')}>
        {history.data && history.data.length > 0 ? (
          <ul className="divide-y divide-border rounded-xl border border-border">
            {history.data.map((entry, index) => (
              <li
                key={entry.item?.id ?? `retirada-${index}`}
                className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm"
              >
                {entry.item ? (
                  <Link
                    to={learningPaths.activity(entry.item.kind, entry.item.slug)}
                    className="font-medium text-brand hover:underline"
                  >
                    {localName(entry.item.title, locale)}
                  </Link>
                ) : (
                  <span className="text-fg-muted">{t('learning.progress.unavailable')}</span>
                )}
                <span className="flex items-center gap-2 text-xs text-fg-muted">
                  <ProgressStatus progress={entry} />
                  {entry.last_activity_at ? formatDate(locale, entry.last_activity_at) : null}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <div className="space-y-3">
            <p className="text-sm text-fg-muted">{t('learning.progress.empty')}</p>
            <Link to={learningPaths.home} className={buttonClasses('secondary')}>
              {t('learning.progress.explore')}
            </Link>
          </div>
        )}
      </Section>
    </section>
  );
}
