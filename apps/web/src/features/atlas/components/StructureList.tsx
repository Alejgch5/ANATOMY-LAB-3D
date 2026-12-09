import type { StructureType } from '@anatomy-lab/api-client';
import { useId, useState } from 'react';
import { Link } from 'react-router';

import { Alert } from '../../../components/ui/Alert';
import { Button } from '../../../components/ui/Button';
import { Spinner } from '../../../components/ui/Spinner';
import { useLocale, useT } from '../../../i18n';
import { describeError } from '../../../utils/errors';
import { type StructureFilters, useStructureList } from '../api';
import { atlasPaths } from '../paths';
import { localName, STRUCTURE_TYPES, typeName } from '../text';
import { FictitiousBadge } from './FictitiousBadge';

interface StructureListProps {
  title: string;
  filters: StructureFilters;
}

/** Estructuras publicadas que cumplen unos filtros, con filtro por tipo y «Cargar más». */
export function StructureList({ title, filters }: StructureListProps) {
  const t = useT();
  const locale = useLocale();
  const typeId = useId();
  const [type, setType] = useState<StructureType | ''>('');
  const query = useStructureList({ ...filters, ...(type ? { type } : {}) });
  const items = query.data?.pages.flatMap((page) => page.results) ?? [];
  const total = query.data?.pages[0]?.count ?? 0;

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 className="text-xl font-semibold">{title}</h2>
        <div className="space-y-1">
          <label htmlFor={typeId} className="block text-xs text-fg-muted">
            {t('atlas.list.type')}
          </label>
          <select
            id={typeId}
            value={type}
            onChange={(event) => setType(event.target.value as StructureType | '')}
            className="rounded-lg border border-border-strong bg-surface-raised px-2 py-1.5 text-sm"
          >
            <option value="">{t('atlas.list.allTypes')}</option>
            {STRUCTURE_TYPES.map((value) => (
              <option key={value} value={value}>
                {typeName(t, value)}
              </option>
            ))}
          </select>
        </div>
      </div>
      {query.isPending ? <Spinner label={t('common.loading')} /> : null}
      {query.isError ? (
        <Alert tone="error">
          {t('atlas.list.error')} {describeError(query.error, t)}
        </Alert>
      ) : null}
      {query.isSuccess && items.length === 0 ? (
        <p className="text-sm text-fg-muted">{t('atlas.list.empty')}</p>
      ) : null}
      {items.length > 0 ? (
        <>
          <p className="text-xs text-fg-muted" aria-live="polite">
            {t('atlas.list.count', { shown: items.length, total })}
          </p>
          <ul className="grid gap-2 sm:grid-cols-2">
            {items.map((item) => (
              <li key={item.id}>
                <Link
                  to={atlasPaths.structure(item.id)}
                  className="flex h-full flex-col gap-1 rounded-lg border border-border bg-surface-raised px-3 py-2 transition-colors hover:border-brand"
                >
                  <span className="font-medium">{localName(item.name, locale, item.code)}</span>
                  <span className="flex flex-wrap items-center gap-2 text-xs text-fg-muted">
                    {typeName(t, item.type)}
                    {item.name.la ? <span className="italic">{item.name.la}</span> : null}
                    {item.is_fictitious ? <FictitiousBadge /> : null}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      ) : null}
      {query.hasNextPage ? (
        <Button
          variant="secondary"
          onClick={() => void query.fetchNextPage()}
          disabled={query.isFetchingNextPage}
        >
          {query.isFetchingNextPage ? t('atlas.list.loadingMore') : t('atlas.list.loadMore')}
        </Button>
      ) : null}
    </section>
  );
}
