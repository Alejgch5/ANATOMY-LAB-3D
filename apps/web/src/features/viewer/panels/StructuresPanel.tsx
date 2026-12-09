import type { AnatomicalRegion, AnatomicalSystem } from '@anatomy-lab/api-client';
import type { AnatomyViewer, ViewerState } from '@anatomy-lab/viewer-core';
import { useId, useMemo, useState } from 'react';

import { useLocale, useT } from '../../../i18n';
import { catalogName } from '../../atlas/text';
import { matchesSearch } from '../text';
import { SmallButton } from './controls';
import { StructureRow } from './StructureRow';
import { StructureTree } from './StructureTree';

interface StructuresPanelProps {
  viewer: AnatomyViewer;
  state: ViewerState;
  systems: AnatomicalSystem[] | undefined;
  regions: AnatomicalRegion[] | undefined;
}

/**
 * Búsqueda (función 14), exploración por sistemas y regiones (funciones 19 y 20) y árbol
 * anatómico del modelo (panel izquierdo del diseño del visor).
 */
export function StructuresPanel({ viewer, state, systems, regions }: StructuresPanelProps) {
  const t = useT();
  const locale = useLocale();
  const ids = { search: useId(), system: useId(), region: useId() };
  const [query, setQuery] = useState('');
  const [system, setSystem] = useState('');
  const [region, setRegion] = useState('');
  const [view, setView] = useState<'list' | 'tree'>('list');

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
      <div role="group" aria-label={t('viewer.structures.view')} className="flex gap-1">
        {(['list', 'tree'] as const).map((mode) => (
          <SmallButton
            key={mode}
            aria-pressed={view === mode}
            onClick={() => setView(mode)}
            className={view === mode ? 'border-brand bg-brand/10' : undefined}
          >
            {t(mode === 'list' ? 'viewer.structures.viewList' : 'viewer.structures.viewTree')}
          </SmallButton>
        ))}
      </div>
      {shown.length === 0 ? (
        <p className="text-sm text-fg-muted">{t('viewer.structures.none')}</p>
      ) : view === 'tree' ? (
        <StructureTree viewer={viewer} state={state} entries={shown} regions={regions} />
      ) : (
        <ul className="space-y-1">
          {shown.map((entry) => (
            <li key={entry.id}>
              <StructureRow viewer={viewer} state={state} entry={entry} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
