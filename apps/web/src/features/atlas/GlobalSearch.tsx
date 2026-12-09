import { type FormEvent, type KeyboardEvent, useId, useState } from 'react';
import { useNavigate } from 'react-router';

import { SearchIcon } from '../../components/icons';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import { useLocale, useT } from '../../i18n';
import { MIN_QUERY_LENGTH, useStructureSuggestions } from './api';
import { FictitiousBadge } from './components/FictitiousBadge';
import { atlasPaths } from './paths';
import { localName, typeName } from './text';

/** Espera tras la última tecla antes de pedir sugerencias. */
export const SEARCH_DEBOUNCE_MS = 250;

type Option = { kind: 'structure'; id: string } | { kind: 'all' };

/**
 * Buscador del atlas (barra superior): combobox con lista de sugerencias según el patrón
 * de WAI-ARIA. Busca en nombres, sinónimos, latín y código; Intro sin opción activa abre la
 * página de resultados.
 */
export function GlobalSearch({ className }: { className?: string }) {
  const t = useT();
  const locale = useLocale();
  const navigate = useNavigate();
  const id = useId();
  const listId = `${id}-list`;
  const [value, setValue] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const query = useDebouncedValue(value, SEARCH_DEBOUNCE_MS);
  const valid = query.trim().length >= MIN_QUERY_LENGTH;
  const suggestions = useStructureSuggestions(query);
  const results = valid ? (suggestions.data?.results ?? []) : [];
  const options: Option[] = valid
    ? [...results.map((item) => ({ kind: 'structure' as const, id: item.id })), { kind: 'all' }]
    : [];
  const expanded = open && valid;

  function reset() {
    setOpen(false);
    setActive(-1);
    setValue('');
  }

  function choose(option: Option | undefined) {
    const text = value.trim();
    if (!option || option.kind === 'all') {
      if (text.length < MIN_QUERY_LENGTH) return;
      void navigate(atlasPaths.search(text));
    } else {
      void navigate(atlasPaths.structure(option.id));
    }
    reset();
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      if (options.length === 0) return;
      event.preventDefault();
      setOpen(true);
      const step = event.key === 'ArrowDown' ? 1 : -1;
      // Sin opción activa, ↓ va a la primera y ↑ a la última; después, recorre en círculo.
      setActive((current) =>
        current < 0
          ? step > 0
            ? 0
            : options.length - 1
          : (current + step + options.length) % options.length,
      );
    } else if (event.key === 'Escape') {
      if (expanded) {
        event.preventDefault();
        setOpen(false);
        setActive(-1);
      } else if (value) {
        event.preventDefault();
        setValue('');
      }
    }
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    choose(active >= 0 && expanded ? options[active] : undefined);
  }

  const optionId = (index: number) => `${id}-option-${index}`;
  const announce =
    expanded && suggestions.isSuccess ? t('atlas.search.available', { count: results.length }) : '';

  return (
    <form role="search" onSubmit={onSubmit} className={['relative', className].join(' ')}>
      <label htmlFor={`${id}-input`} className="sr-only">
        {t('atlas.search.label')}
      </label>
      <SearchIcon
        aria-hidden="true"
        width={16}
        height={16}
        className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-fg-muted"
      />
      <input
        id={`${id}-input`}
        type="search"
        role="combobox"
        autoComplete="off"
        aria-autocomplete="list"
        aria-expanded={expanded}
        aria-controls={listId}
        aria-activedescendant={expanded && active >= 0 ? optionId(active) : undefined}
        value={value}
        placeholder={t('atlas.search.placeholder')}
        onChange={(event) => {
          setValue(event.target.value);
          setOpen(true);
          setActive(-1);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={onKeyDown}
        className="w-full rounded-lg border border-border-strong bg-surface-raised py-1.5 pr-3 pl-8 text-sm"
      />
      <div
        hidden={!expanded}
        className="absolute top-full right-0 left-0 z-30 mt-1 max-h-96 overflow-y-auto rounded-xl border border-border bg-surface-raised p-1 shadow-lg sm:min-w-80"
      >
        {suggestions.isPending ? (
          <p className="px-3 py-2 text-sm text-fg-muted">{t('atlas.search.loading')}</p>
        ) : null}
        {suggestions.isError ? (
          <p className="px-3 py-2 text-sm text-danger">{t('atlas.search.error')}</p>
        ) : null}
        {suggestions.isSuccess && results.length === 0 ? (
          <p className="px-3 py-2 text-sm text-fg-muted">
            {t('atlas.search.none', { query: query.trim() })}
          </p>
        ) : null}
        <ul id={listId} role="listbox" aria-label={t('atlas.search.suggestions')}>
          {options.map((option, index) => {
            const item = option.kind === 'structure' ? results[index] : undefined;
            return (
              <li
                key={option.kind === 'structure' ? option.id : 'all'}
                id={optionId(index)}
                role="option"
                aria-selected={index === active}
                // mousedown antes del blur: el clic no cierra la lista antes de elegir.
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => choose(option)}
                className={[
                  'cursor-pointer rounded-lg px-3 py-2 text-sm',
                  index === active ? 'bg-brand/15' : 'hover:bg-surface-muted',
                ].join(' ')}
              >
                {item ? (
                  <>
                    <span className="block font-medium">
                      {localName(item.name, locale, item.code)}
                    </span>
                    <span className="flex flex-wrap items-center gap-2 text-xs text-fg-muted">
                      {typeName(t, item.type)}
                      {item.name.la ? <span className="italic">{item.name.la}</span> : null}
                      {item.is_fictitious ? <FictitiousBadge /> : null}
                    </span>
                  </>
                ) : (
                  <span className="font-medium text-brand">
                    {t('atlas.search.seeAll', { query: value.trim() })}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      </div>
      <div aria-live="polite" className="sr-only">
        {announce}
      </div>
    </form>
  );
}
