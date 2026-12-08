import type { AnatomicalRegion, AnatomicalSystem } from '@anatomy-lab/api-client';
import type { AnatomyViewer, ViewerState } from '@anatomy-lab/viewer-core';
import { useId, useMemo, useState } from 'react';

import { useLocale, useT } from '../../../i18n';
import { catalogName, matchesSearch, structureName, typeName } from '../text';
import { SmallButton } from './controls';

interface StructuresPanelProps {
  viewer: AnatomyViewer;
  state: ViewerState;
  systems: AnatomicalSystem[] | undefined;
  regions: AnatomicalRegion[] | undefined;
}

/** Búsqueda (función 14) y exploración por sistemas y regiones (funciones 19 y 20). */
export function StructuresPanel({ viewer, state, systems, regions }: StructuresPanelProps) {
  const t = useT();
  const locale = useLocale();
  const ids = { search: useId(), system: useId(), region: useId() };
  const [query, setQuery] = useState('');
  const [system, setSystem] = useState('');
  const [region, setRegion] = useState('');

  const systemCodes = useMemo(
    () => [...new Set(state.structures.flatMap((entry) => entry.systems))].sort(),
    [state.structures],
  );
  const regionCodes = useMemo(
    () => [...new Set(state.structures.flatMap((entry) => entry.regions))].sort(),
    [state.structures],
  );
  const shown = state.structures.filter(
    (entry) =>
      matchesSearch(entry, query) &&
      (!system || entry.systems.includes(system)) &&
      (!region || entry.regions.includes(region)),
  );

  function applyFilter(next: { system?: string; region?: string }) {
    const value = { system, region, ...next };
    setSystem(value.system);
    setRegion(value.region);
    viewer.setFilter({ system: value.system || null, region: value.region || null });
  }

  function showAll() {
    setSystem('');
    setRegion('');
    setQuery('');
    viewer.showAll();
  }

  return (
    <div className="space-y-4">
      <div className="space-y-1">
        <label htmlFor={ids.search} className="block text-sm font-medium">
          {t('viewer.structures.search')}
        </label>
        <input
          id={ids.search}
          type="search"
          value={query}
          placeholder={t('viewer.structures.searchPlaceholder')}
          onChange={(event) => setQuery(event.target.value)}
          className="w-full rounded-lg border border-border-strong bg-surface px-3 py-2 text-sm"
        />
      </div>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-1">
        <div className="space-y-1">
          <label htmlFor={ids.system} className="block text-sm">
            {t('viewer.structures.system')}
          </label>
          <select
            id={ids.system}
            value={system}
            onChange={(event) => applyFilter({ system: event.target.value })}
            className="w-full rounded-lg border border-border-strong bg-surface px-2 py-1.5 text-sm"
          >
            <option value="">{t('viewer.structures.allSystems')}</option>
            {systemCodes.map((code) => (
              <option key={code} value={code}>
                {catalogName(systems, code, locale)}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1">
          <label htmlFor={ids.region} className="block text-sm">
            {t('viewer.structures.region')}
          </label>
          <select
            id={ids.region}
            value={region}
            onChange={(event) => applyFilter({ region: event.target.value })}
            className="w-full rounded-lg border border-border-strong bg-surface px-2 py-1.5 text-sm"
          >
            <option value="">{t('viewer.structures.allRegions')}</option>
            {regionCodes.map((code) => (
              <option key={code} value={code}>
                {catalogName(regions, code, locale)}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-fg-muted" aria-live="polite">
          {t('viewer.structures.count', { shown: shown.length, total: state.structures.length })}
        </p>
        <SmallButton onClick={showAll}>{t('viewer.structures.showAll')}</SmallButton>
      </div>
      {shown.length === 0 ? (
        <p className="text-sm text-fg-muted">{t('viewer.structures.none')}</p>
      ) : (
        <ul className="space-y-1">
          {shown.map((entry) => {
            const name = structureName(entry, locale);
            const selected = state.selection.includes(entry.id);
            const hidden = viewer.hiddenReason(entry.id) !== null;
            return (
              <li key={entry.id} className="flex items-center gap-1">
                <button
                  type="button"
                  aria-pressed={selected}
                  onClick={() => viewer.select(entry.id)}
                  className={[
                    'min-w-0 flex-1 rounded-lg px-2 py-1.5 text-left text-sm transition-colors',
                    selected ? 'bg-brand/15 text-fg' : 'hover:bg-surface-muted',
                  ].join(' ')}
                >
                  <span className="block truncate font-medium">{name}</span>
                  <span className="block truncate text-xs text-fg-muted">
                    {typeName(t, entry.type)}
                    {hidden ? ` · ${t('viewer.structures.hidden')}` : ''}
                  </span>
                </button>
                <button
                  type="button"
                  aria-label={t('viewer.structures.compare', { name })}
                  title={t('viewer.structures.compare', { name })}
                  onClick={() => viewer.select(entry.id, true)}
                  className="rounded-md px-2 py-1 text-lg leading-none text-fg-muted hover:bg-surface-muted hover:text-fg"
                >
                  +
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
