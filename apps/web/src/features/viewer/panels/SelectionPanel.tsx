import type { AnatomicalRegion, AnatomicalSystem } from '@anatomy-lab/api-client';
import type { AnatomyViewer, StructureEntry, ViewerState } from '@anatomy-lab/viewer-core';
import { useEffect, useState } from 'react';

import { type MessageKey, type Translate, useLocale, useT } from '../../../i18n';
import { useStructureCard, useStructureRelations } from '../api';
import { catalogName, layerName, structureName, typeName } from '../text';
import { selectionColor } from './colors';
import { CheckboxField, PanelSection, RangeField, SmallButton } from './controls';

interface SelectionPanelProps {
  viewer: AnatomyViewer;
  state: ViewerState;
  systems: AnatomicalSystem[] | undefined;
  regions: AnatomicalRegion[] | undefined;
}

function lateralities(t: Translate, entry: StructureEntry): string {
  return entry.lateralities
    .map((item) => t(`viewer.lateralities.${item}` as MessageKey))
    .join(', ');
}

function Relations({ viewer, primary }: { viewer: AnatomyViewer; primary: string }) {
  const t = useT();
  const locale = useLocale();
  const relations = useStructureRelations(primary);
  const [highlight, setHighlight] = useState(false);
  const items = relations.data ?? [];

  useEffect(() => {
    if (highlight && relations.data) {
      viewer.showRelations(
        primary,
        relations.data.map((item) => ({
          structureId: item.related_structure.id,
          category: item.category,
        })),
      );
    } else {
      viewer.clearRelations();
    }
  }, [highlight, primary, relations.data, viewer]);

  useEffect(() => () => viewer.clearRelations(), [viewer]);

  const present = items.filter((item) => viewer.registry.has(item.related_structure.id)).length;

  return (
    <PanelSection title={t('viewer.selection.relations')}>
      {relations.isPending ? (
        <p className="text-sm text-fg-muted">{t('viewer.selection.relationsLoading')}</p>
      ) : null}
      {relations.isError ? (
        <p className="text-sm text-danger">{t('viewer.selection.relationsError')}</p>
      ) : null}
      {relations.isSuccess && items.length === 0 ? (
        <p className="text-sm text-fg-muted">{t('viewer.selection.relationsNone')}</p>
      ) : null}
      {items.length > 0 ? (
        <>
          <CheckboxField
            label={`${t('viewer.selection.showRelations')} (${t('viewer.selection.inModel', { count: present })})`}
            checked={highlight}
            onChecked={setHighlight}
          />
          <ul className="space-y-1 text-sm">
            {items.map((item) => {
              const related = item.related_structure;
              const inModel = viewer.registry.has(related.id);
              const name = related.name[locale] || related.name.es || related.code;
              return (
                <li key={item.id} className="flex flex-wrap items-baseline gap-x-1">
                  <span className="text-fg-muted">
                    {item.label[locale] || item.label.es}
                    {' · '}
                    {t(`viewer.selection.categories.${item.category}` as MessageKey)}:
                  </span>
                  {inModel ? (
                    <button
                      type="button"
                      onClick={() => viewer.select(related.id)}
                      className="font-medium text-brand hover:underline"
                    >
                      {name}
                    </button>
                  ) : (
                    <span>
                      {name}{' '}
                      <span className="text-xs text-fg-muted">
                        ({t('viewer.selection.notInModel')})
                      </span>
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      ) : null}
    </PanelSection>
  );
}

function Details({
  viewer,
  state,
  entry,
  systems,
  regions,
}: SelectionPanelProps & { entry: StructureEntry }) {
  const t = useT();
  const locale = useLocale();
  const card = useStructureCard(entry.id);
  const reason = viewer.hiddenReason(entry.id);
  const opacity = state.structureOpacity[entry.id] ?? 1;
  const description = card.data?.description[locale] || card.data?.description.es;
  const rows: [string, string][] = [
    [t('viewer.selection.type'), typeName(t, entry.type)],
    [t('viewer.selection.layer'), layerName(t, entry.layer)],
    [t('viewer.selection.laterality'), lateralities(t, entry)],
    [
      t('viewer.selection.systems'),
      entry.systems.map((code) => catalogName(systems, code, locale)).join(', '),
    ],
    [
      t('viewer.selection.regions'),
      entry.regions.map((code) => catalogName(regions, code, locale)).join(', '),
    ],
  ];

  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-lg font-semibold">{structureName(entry, locale)}</h3>
        <dl className="mt-1 space-y-0.5 text-xs text-fg-muted">
          {(['es', 'en', 'la'] as const).map((language) =>
            entry.name[language] ? (
              <div key={language} className="flex gap-1">
                <dt>{t(`viewer.selection.names.${language}` as MessageKey)}:</dt>
                <dd className={language === 'la' ? 'italic' : undefined}>{entry.name[language]}</dd>
              </div>
            ) : null,
          )}
        </dl>
      </div>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
        {rows.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-fg-muted">{label}</dt>
            <dd>{value || '—'}</dd>
          </div>
        ))}
      </dl>
      {description ? (
        <p className="text-sm">
          <span className="sr-only">{t('viewer.selection.description')}: </span>
          {description}
        </p>
      ) : null}
      {reason ? (
        <div className="flex flex-wrap items-center gap-2 rounded-lg bg-warning/10 px-2 py-1.5 text-sm text-warning">
          <span>{t(`viewer.selection.hiddenReasons.${reason}` as MessageKey)}</span>
          <SmallButton onClick={() => viewer.reveal(entry.id)}>
            {t('viewer.selection.show')}
          </SmallButton>
        </div>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <SmallButton onClick={() => viewer.hide([entry.id])} disabled={reason === 'hidden'}>
          {t('viewer.selection.hide')}
        </SmallButton>
        <SmallButton onClick={() => viewer.isolate(state.selection)}>
          {t('viewer.selection.isolate')}
        </SmallButton>
        <SmallButton onClick={() => viewer.isolate(state.selection, 'ghost')}>
          {t('viewer.selection.isolateGhost')}
        </SmallButton>
        {state.isolated ? (
          <SmallButton onClick={() => viewer.clearIsolation()}>
            {t('viewer.selection.clearIsolation')}
          </SmallButton>
        ) : null}
        <SmallButton onClick={() => void viewer.focusSelection()}>
          {t('viewer.selection.focus')}
        </SmallButton>
      </div>
      <RangeField
        label={t('viewer.selection.opacity', { value: Math.round(opacity * 100) })}
        min={0}
        max={100}
        step={5}
        value={Math.round(opacity * 100)}
        onValue={(value) => viewer.setStructureOpacity(entry.id, value / 100)}
      />
      <Relations viewer={viewer} primary={entry.id} />
    </div>
  );
}

function Comparison({
  viewer,
  state,
  entries,
  systems,
  regions,
}: SelectionPanelProps & { entries: StructureEntry[] }) {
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

/** Selección individual (4), resaltado (5), ocultar, aislar, transparencia, relaciones y comparación (18). */
export function SelectionPanel(props: SelectionPanelProps) {
  const t = useT();
  const { viewer, state } = props;
  const entries = state.selection
    .map((id) => state.structures.find((entry) => entry.id === id))
    .filter((entry): entry is StructureEntry => entry !== undefined);
  const primary = entries[0];
  if (!primary) {
    return <p className="text-sm text-fg-muted">{t('viewer.selection.empty')}</p>;
  }
  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-fg-muted">{t('viewer.selection.title')}</h2>
        <SmallButton onClick={() => viewer.clearSelection()}>
          {t('viewer.selection.clear')}
        </SmallButton>
      </div>
      <Details {...props} entry={primary} />
      {entries.length > 1 ? <Comparison {...props} entries={entries} /> : null}
    </div>
  );
}
