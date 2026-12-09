import { type FormEvent, useId, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';

import { Button } from '../../components/ui/Button';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { useT } from '../../i18n';
import { MIN_QUERY_LENGTH } from './api';
import { Breadcrumbs } from './components/Breadcrumbs';
import { StructureList } from './components/StructureList';
import { atlasPaths, QUERY_PARAM } from './paths';

/** Resultados de búsqueda del atlas (/atlas/search?q=): todos, paginados y filtrables. */
export function SearchPage() {
  const t = useT();
  const navigate = useNavigate();
  const inputId = useId();
  const [params] = useSearchParams();
  const query = (params.get(QUERY_PARAM) ?? '').trim();
  const [draft, setDraft] = useState(query);
  const [synced, setSynced] = useState(query);
  // Si la consulta cambia desde fuera (buscador de la cabecera), el campo la refleja.
  if (synced !== query) {
    setSynced(query);
    setDraft(query);
  }
  useDocumentTitle(query ? t('atlas.search.results', { query }) : t('atlas.search.title'));
  const valid = query.length >= MIN_QUERY_LENGTH;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (draft.trim().length >= MIN_QUERY_LENGTH) void navigate(atlasPaths.search(draft));
  }

  return (
    <section className="mx-auto w-full max-w-6xl space-y-6 px-4 py-10">
      <Breadcrumbs
        items={[
          { label: t('atlas.breadcrumbs.atlas'), to: atlasPaths.home },
          { label: t('atlas.breadcrumbs.search') },
        ]}
      />
      <h1 className="text-3xl font-bold tracking-tight">{t('atlas.search.title')}</h1>
      <form role="search" onSubmit={submit} className="flex max-w-xl flex-wrap items-end gap-2">
        <div className="min-w-0 flex-1 space-y-1">
          <label htmlFor={inputId} className="block text-sm font-medium">
            {t('atlas.search.label')}
          </label>
          <input
            id={inputId}
            type="search"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder={t('atlas.search.placeholder')}
            className="w-full rounded-lg border border-border-strong bg-surface-raised px-3 py-2 text-sm"
          />
        </div>
        <Button type="submit">{t('atlas.search.submit')}</Button>
      </form>
      {valid ? (
        <StructureList
          key={query}
          title={t('atlas.search.results', { query })}
          filters={{ search: query }}
        />
      ) : (
        <p className="text-sm text-fg-muted">
          {query ? t('atlas.search.hint', { min: MIN_QUERY_LENGTH }) : t('atlas.search.empty')}
        </p>
      )}
    </section>
  );
}
