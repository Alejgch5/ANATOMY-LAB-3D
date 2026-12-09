import type { AnatomicalRegion, AnatomicalSystem } from '@anatomy-lab/api-client';
import type { AnatomyViewer, StructureEntry, ViewerState } from '@anatomy-lab/viewer-core';

import { useLocale, useT } from '../../../i18n';
import { catalogName, layerName, typeName } from '../../atlas/text';
import { structureName } from '../text';
import { selectionColor } from './colors';
import { PanelSection, SmallButton } from './controls';
import { lateralities } from './lateralities';

interface ComparisonProps {
  viewer: AnatomyViewer;
  state: ViewerState;
  entries: StructureEntry[];
  systems: AnatomicalSystem[] | undefined;
  regions: AnatomicalRegion[] | undefined;
}

/** Comparación de estructuras (función 18): colores de la selección y tabla de atributos. */
export function Comparison({ viewer, state, entries, systems, regions }: ComparisonProps) {
  const t = useT();
  const locale = useLocale();
  const rows: [string, (entry: StructureEntry) => string][] = [
    [t('viewer.selection.type'), (entry) => typeName(t, entry.type)],
    [t('viewer.selection.layer'), (entry) => layerName(t, entry.layer)],
    [t('viewer.selection.laterality'), (entry) => lateralities(t, entry)],
    [
      t('viewer.selection.systems'),
      (entry) => entry.systems.map((code) => catalogName(systems, code, locale)).join(', '),
    ],
    [
      t('viewer.selection.regions'),
      (entry) => entry.regions.map((code) => catalogName(regions, code, locale)).join(', '),
    ],
  ];
  return (
    <PanelSection title={t('viewer.selection.comparing', { count: entries.length })}>
      <ul className="space-y-1">
        {entries.map((entry, index) => {
          const name = structureName(entry, locale);
          return (
            <li key={entry.id} className="flex items-center gap-2 text-sm">
              <span
                aria-hidden="true"
                className="size-3 shrink-0 rounded-full"
                style={{ backgroundColor: selectionColor(index) }}
              />
              <span className="min-w-0 flex-1 truncate">{name}</span>
              <button
                type="button"
                aria-label={t('viewer.selection.remove', { name })}
                onClick={() => viewer.select(entry.id, true)}
                className="rounded px-1.5 text-fg-muted hover:bg-surface-muted hover:text-fg"
              >
                ×
              </button>
            </li>
          );
        })}
      </ul>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr>
              <th scope="col" className="sr-only">
                {t('viewer.selection.title')}
              </th>
              {entries.map((entry) => (
                <th key={entry.id} scope="col" className="px-1 py-1 font-semibold">
                  {structureName(entry, locale)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(([label, value]) => (
              <tr key={label} className="border-t border-border">
                <th scope="row" className="py-1 pr-2 font-normal text-fg-muted">
                  {label}
                </th>
                {entries.map((entry) => (
                  <td key={entry.id} className="px-1 py-1">
                    {value(entry) || '—'}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-fg-muted">{t('viewer.selection.compareHelp')}</p>
      <SmallButton onClick={() => viewer.isolate(state.selection)}>
        {t('viewer.selection.isolate')}
      </SmallButton>
    </PanelSection>
  );
}
