import type { CitedSource } from '@anatomy-lab/api-client';
import { type KeyboardEvent, useId, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';

import { Alert } from '../../components/ui/Alert';
import { Spinner } from '../../components/ui/Spinner';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { useLocale, useT } from '../../i18n';
import { describeError } from '../../utils/errors';
import { sourceHref } from '../atlas/card/citations';
import { FictitiousBadge } from '../atlas/components/FictitiousBadge';
import { atlasPaths } from '../atlas/paths';
import { localName } from '../atlas/text';
import { learningPaths } from '../learning/paths';
import {
  type GlossaryLanguage,
  useCitedSource,
  useCitedSources,
  useGlossary,
  useGlossaryIndex,
  useImages,
} from './api';
import { ImageCard } from './ImageCard';

const SECTIONS = ['glossary', 'images', 'bibliography'] as const;
type Section = (typeof SECTIONS)[number];
const SECTION_PARAM = 'seccion';
const LETTERS = [...'abcdefghijklmnopqrstuvwxyz', '#'];
const INPUT = 'mt-1 w-full rounded-lg border border-border bg-surface-raised px-3 py-2 text-sm';

function Glossary() {
  const t = useT();
  const locale = useLocale();
  const ids = useId();
  const [letter, setLetter] = useState('');
  const [language, setLanguage] = useState<GlossaryLanguage | ''>('');
  const [text, setText] = useState('');
  const search = useDebouncedValue(text.trim(), 300);
  const index = useGlossaryIndex(language || undefined).data ?? [];
  const counts = new Map(index.map((entry) => [entry.letter, entry.count]));
  const terms = useGlossary({
    letter: search ? undefined : letter,
    language: language || undefined,
    search,
  });

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor={`${ids}-search`} className="block text-sm font-medium">
            {t('learning.library.glossary.search')}
          </label>
          <input
            id={`${ids}-search`}
            type="search"
            value={text}
            onChange={(event) => setText(event.target.value)}
            className={INPUT}
          />
        </div>
        <div>
          <label htmlFor={`${ids}-language`} className="block text-sm font-medium">
            {t('learning.library.glossary.language')}
          </label>
          <select
            id={`${ids}-language`}
            value={language}
            onChange={(event) => setLanguage(event.target.value as GlossaryLanguage | '')}
            className={INPUT}
          >
            <option value="">{t('learning.library.glossary.languages.all')}</option>
            {(['es', 'en', 'la'] as const).map((value) => (
              <option key={value} value={value}>
                {t(`learning.library.glossary.languages.${value}`)}
              </option>
            ))}
          </select>
        </div>
      </div>
      <nav aria-label={t('learning.library.glossary.letters')}>
        <ul className="flex flex-wrap gap-1">
          <li>
            <button
              type="button"
              aria-pressed={letter === ''}
              onClick={() => setLetter('')}
              className={`rounded px-2 py-1 text-sm ${letter === '' ? 'bg-brand text-brand-fg' : 'hover:bg-surface-muted'}`}
            >
              {t('learning.library.glossary.allLetters')}
            </button>
          </li>
          {LETTERS.map((value) => (
            <li key={value}>
              <button
                type="button"
                aria-pressed={letter === value}
                disabled={!counts.has(value)}
                onClick={() => setLetter(value)}
                className={`w-8 rounded py-1 text-sm uppercase disabled:opacity-30 ${letter === value ? 'bg-brand text-brand-fg' : 'hover:bg-surface-muted'}`}
              >
                {value}
              </button>
            </li>
          ))}
        </ul>
      </nav>
      {terms.isError ? (
        <Alert tone="error">
          {t('learning.library.loadError')} {describeError(terms.error, t)}
        </Alert>
      ) : null}
      {terms.isPending ? <Spinner label={t('common.loading')} /> : null}
      {terms.data ? (
        <>
          <p className="text-sm text-fg-muted" aria-live="polite">
            {t('learning.library.glossary.count', { count: terms.data.count })}
          </p>
          {terms.data.results.length === 0 ? (
            <p className="text-fg-muted">{t('learning.library.glossary.empty')}</p>
          ) : (
            <dl className="divide-y divide-border rounded-xl border border-border">
              {terms.data.results.map((term) => (
                <div
                  key={`${term.structure.id}-${term.language}-${term.text}`}
                  className="grid gap-1 p-3 sm:grid-cols-[1fr_auto]"
                >
                  <dt className="font-medium">
                    <span lang={term.language}>{term.text}</span>{' '}
                    <span className="text-xs font-normal text-fg-muted">
                      {t(`learning.library.glossary.languages.${term.language}`)} ·{' '}
                      {t(`learning.library.glossary.types.${term.type}`)}
                    </span>
                    {term.is_fictitious ? (
                      <span className="ml-2 align-middle">
                        <FictitiousBadge />
                      </span>
                    ) : null}
                  </dt>
                  <dd className="text-sm">
                    <Link
                      to={atlasPaths.structure(term.structure.id)}
                      className="text-brand hover:underline"
                    >
                      {t('learning.library.glossary.structure', {
                        name: localName(term.structure.name, locale),
                      })}
                    </Link>
                  </dd>
                </div>
              ))}
            </dl>
          )}
        </>
      ) : null}
    </div>
  );
}

function Images() {
  const t = useT();
  const images = useImages();
  if (images.isError) {
    return (
      <Alert tone="error">
        {t('learning.library.loadError')} {describeError(images.error, t)}
      </Alert>
    );
  }
  if (!images.data) return <Spinner label={t('common.loading')} />;
  if (images.data.length === 0) {
    return <p className="text-fg-muted">{t('learning.library.images.empty')}</p>;
  }
  return (
    <ul className="grid gap-4 sm:grid-cols-2">
      {images.data.map((image) => (
        <li key={image.id}>
          <ImageCard image={image} />
        </li>
      ))}
    </ul>
  );
}

function SourceUses({ id }: { id: string }) {
  const t = useT();
  const locale = useLocale();
  const detail = useCitedSource(id);
  if (!detail.data) return <Spinner label={t('common.loading')} />;
  const { structures, activities } = detail.data.cited_by;
  return (
    <div className="grid gap-3 text-sm sm:grid-cols-2">
      {structures.length > 0 ? (
        <div>
          <p className="font-medium">{t('learning.library.bibliography.structures')}</p>
          <ul className="list-disc pl-5">
            {structures.map((structure) => (
              <li key={structure.id}>
                <Link
                  to={atlasPaths.structure(structure.id)}
                  className="text-brand hover:underline"
                >
                  {localName(structure.name, locale)}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {activities.length > 0 ? (
        <div>
          <p className="font-medium">{t('learning.library.bibliography.activities')}</p>
          <ul className="list-disc pl-5">
            {activities.map((activity) => (
              <li key={`${activity.kind}-${activity.slug}`}>
                <Link
                  to={learningPaths.activity(activity.kind, activity.slug)}
                  className="text-brand hover:underline"
                >
                  {localName(activity.title, locale)}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

function SourceItem({ source }: { source: CitedSource }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const usesId = useId();
  const href = sourceHref(source);
  return (
    <li className="space-y-2 p-4">
      <p className="text-sm">
        {source.citation || source.title}
        {source.is_fictitious ? (
          <span className="ml-2 align-middle">
            <FictitiousBadge />
          </span>
        ) : null}
        {href ? (
          <>
            {' '}
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="text-brand underline underline-offset-2 hover:no-underline"
            >
              {t('atlas.card.sourceLink')}
            </a>
          </>
        ) : null}
      </p>
      <p className="text-xs text-fg-muted">
        {t('learning.library.bibliography.citedIn', {
          structures: source.structure_count,
          relationships: source.relationship_count,
          activities: source.activity_count,
        })}
      </p>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={usesId}
        onClick={() => setOpen((value) => !value)}
        className="text-xs font-semibold text-brand hover:underline"
      >
        {open
          ? t('learning.library.bibliography.hideUses')
          : t('learning.library.bibliography.showUses')}
      </button>
      <div id={usesId} hidden={!open}>
        {open ? <SourceUses id={source.id} /> : null}
      </div>
    </li>
  );
}

function Bibliography() {
  const t = useT();
  const ids = useId();
  const [text, setText] = useState('');
  const search = useDebouncedValue(text.trim(), 300);
  const sources = useCitedSources(search);
  return (
    <div className="space-y-4">
      <div className="max-w-md">
        <label htmlFor={`${ids}-search`} className="block text-sm font-medium">
          {t('learning.library.bibliography.search')}
        </label>
        <input
          id={`${ids}-search`}
          type="search"
          value={text}
          onChange={(event) => setText(event.target.value)}
          className={INPUT}
        />
      </div>
      {sources.isError ? (
        <Alert tone="error">
          {t('learning.library.loadError')} {describeError(sources.error, t)}
        </Alert>
      ) : null}
      {sources.isPending ? <Spinner label={t('common.loading')} /> : null}
      {sources.data && sources.data.length === 0 ? (
        <p className="text-fg-muted">{t('learning.library.bibliography.empty')}</p>
      ) : null}
      {sources.data && sources.data.length > 0 ? (
        <ol className="divide-y divide-border rounded-xl border border-border">
          {sources.data.map((source) => (
            <SourceItem key={source.id} source={source} />
          ))}
        </ol>
      ) : null}
    </div>
  );
}

/** Biblioteca anatómica (/library): glosario, imágenes y bibliografía (módulo 04). */
export function LibraryPage() {
  const t = useT();
  useDocumentTitle(t('learning.library.title'));
  const [params, setParams] = useSearchParams();
  const requested = params.get(SECTION_PARAM) as Section | null;
  const section: Section = requested && SECTIONS.includes(requested) ? requested : 'glossary';
  const prefix = useId();
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const select = (value: Section) => setParams({ [SECTION_PARAM]: value }, { replace: true });

  // Patrón WAI-ARIA de pestañas: las flechas, Inicio y Fin cambian de pestaña.
  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const index = SECTIONS.indexOf(section);
    const moves: Record<string, number> = {
      ArrowRight: (index + 1) % SECTIONS.length,
      ArrowLeft: (index - 1 + SECTIONS.length) % SECTIONS.length,
      Home: 0,
      End: SECTIONS.length - 1,
    };
    const next = moves[event.key];
    const value = next === undefined ? undefined : SECTIONS[next];
    if (next === undefined || !value) return;
    event.preventDefault();
    select(value);
    buttons.current[next]?.focus();
  }

  return (
    <section className="mx-auto w-full max-w-5xl space-y-6 px-4 py-10">
      <header className="space-y-2">
        <h1 className="text-3xl font-bold tracking-tight">{t('learning.library.title')}</h1>
        <p className="max-w-3xl text-fg-muted">{t('learning.library.description')}</p>
      </header>
      <div
        role="tablist"
        aria-label={t('learning.library.title')}
        onKeyDown={onKeyDown}
        className="flex gap-1 border-b border-border"
      >
        {SECTIONS.map((value, index) => (
          <button
            key={value}
            ref={(element) => {
              buttons.current[index] = element;
            }}
            type="button"
            role="tab"
            id={`${prefix}-${value}-tab`}
            aria-controls={`${prefix}-${value}-panel`}
            aria-selected={section === value}
            tabIndex={section === value ? 0 : -1}
            onClick={() => select(value)}
            className={`border-b-2 px-3 py-2 text-sm font-medium ${
              section === value
                ? 'border-brand text-fg'
                : 'border-transparent text-fg-muted hover:text-fg'
            }`}
          >
            {t(`learning.library.tabs.${value}`)}
          </button>
        ))}
      </div>
      <div
        role="tabpanel"
        id={`${prefix}-${section}-panel`}
        aria-labelledby={`${prefix}-${section}-tab`}
      >
        {section === 'glossary' ? <Glossary /> : null}
        {section === 'images' ? <Images /> : null}
        {section === 'bibliography' ? <Bibliography /> : null}
      </div>
    </section>
  );
}
