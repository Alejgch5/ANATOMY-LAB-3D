import type { ActivityProgress, LearningKind, LearningLevel } from '@anatomy-lab/api-client';
import { useId, useMemo, useState } from 'react';
import { Link } from 'react-router';

import { Alert } from '../../components/ui/Alert';
import { Spinner } from '../../components/ui/Spinner';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { useLocale, useT } from '../../i18n';
import { describeError } from '../../utils/errors';
import { useRegions } from '../atlas/api';
import { localName } from '../atlas/text';
import { useSession } from '../authentication/hooks';
import { useLearningItems, useProgressHistory } from './api';
import { ActivityCard } from './components/ActivityCard';

const KINDS: LearningKind[] = ['LESSON', 'TOUR', 'DISSECTION', 'CASE'];
const LEVELS: LearningLevel[] = ['INTRODUCTORY', 'INTERMEDIATE', 'ADVANCED'];
const SELECT =
  'mt-1 w-full rounded-lg border border-border bg-surface-raised px-3 py-2 text-sm text-fg';

/** Catálogo de actividades publicadas (/learning). */
export function LearningHomePage() {
  const t = useT();
  const locale = useLocale();
  useDocumentTitle(t('learning.home.title'));
  const ids = useId();
  const { isAuthenticated } = useSession();
  const [kind, setKind] = useState<LearningKind | ''>('');
  const [level, setLevel] = useState<LearningLevel | ''>('');
  const [region, setRegion] = useState('');
  const [text, setText] = useState('');
  const search = useDebouncedValue(text.trim(), 300);
  const items = useLearningItems({
    kind: kind || undefined,
    level: level || undefined,
    region: region || undefined,
    search: search.length >= 2 ? search : undefined,
  });
  const regions = useRegions().data ?? [];
  const history = useProgressHistory().data;
  const progressById = useMemo(() => {
    const map = new Map<string, ActivityProgress>();
    for (const entry of history ?? []) if (entry.item) map.set(entry.item.id, entry);
    return map;
  }, [history]);
  const groups = KINDS.filter((value) => !kind || value === kind)
    .map((value) => ({
      kind: value,
      items: (items.data ?? []).filter((item) => item.kind === value),
    }))
    .filter((group) => group.items.length > 0);

  return (
    <section className="mx-auto w-full max-w-6xl space-y-8 px-4 py-10">
      <header className="space-y-2">
        <h1 className="text-3xl font-bold tracking-tight">{t('learning.home.title')}</h1>
        <p className="max-w-3xl text-fg-muted">{t('learning.home.description')}</p>
        {isAuthenticated ? null : (
          <p className="text-sm">
            <Link to="/login?next=/learning" className="font-semibold text-brand hover:underline">
              {t('learning.home.signInHint')}
            </Link>
          </p>
        )}
      </header>

      <form
        role="search"
        aria-label={t('learning.home.filters')}
        onSubmit={(event) => event.preventDefault()}
        className="grid gap-3 rounded-xl border border-border bg-surface p-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        <div>
          <label htmlFor={`${ids}-kind`} className="block text-sm font-medium">
            {t('learning.home.kind')}
          </label>
          <select
            id={`${ids}-kind`}
            value={kind}
            onChange={(event) => setKind(event.target.value as LearningKind | '')}
            className={SELECT}
          >
            <option value="">{t('learning.home.allKinds')}</option>
            {KINDS.map((value) => (
              <option key={value} value={value}>
                {t(`learning.kindsPlural.${value}`)}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor={`${ids}-level`} className="block text-sm font-medium">
            {t('learning.home.level')}
          </label>
          <select
            id={`${ids}-level`}
            value={level}
            onChange={(event) => setLevel(event.target.value as LearningLevel | '')}
            className={SELECT}
          >
            <option value="">{t('learning.home.allLevels')}</option>
            {LEVELS.map((value) => (
              <option key={value} value={value}>
                {t(`learning.levels.${value}`)}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor={`${ids}-region`} className="block text-sm font-medium">
            {t('learning.home.region')}
          </label>
          <select
            id={`${ids}-region`}
            value={region}
            onChange={(event) => setRegion(event.target.value)}
            className={SELECT}
          >
            <option value="">{t('learning.home.allRegions')}</option>
            {regions.map((entry) => (
              <option key={entry.code} value={entry.code}>
                {localName(entry.name, locale)}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor={`${ids}-search`} className="block text-sm font-medium">
            {t('learning.home.search')}
          </label>
          <input
            id={`${ids}-search`}
            type="search"
            value={text}
            placeholder={t('learning.home.searchPlaceholder')}
            onChange={(event) => setText(event.target.value)}
            className={SELECT}
          />
        </div>
      </form>

      {items.isPending ? <Spinner label={t('common.loading')} /> : null}
      {items.isError ? (
        <Alert tone="error">
          {t('learning.home.loadError')} {describeError(items.error, t)}
        </Alert>
      ) : null}
      {items.isSuccess && groups.length === 0 ? (
        <p className="text-fg-muted">{t('learning.home.empty')}</p>
      ) : null}
      {groups.map((group) => (
        <section key={group.kind} aria-labelledby={`${ids}-${group.kind}`} className="space-y-3">
          <h2 id={`${ids}-${group.kind}`} className="text-xl font-semibold">
            {t(`learning.kindsPlural.${group.kind}`)}
          </h2>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {group.items.map((item) => (
              <li key={item.id}>
                <ActivityCard item={item} progress={progressById.get(item.id)} />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </section>
  );
}
