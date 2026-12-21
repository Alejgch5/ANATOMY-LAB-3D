import type { AnatomicalRegion, AnatomicalSystem } from '@anatomy-lab/api-client';
import type { AnatomyViewer, StructureEntry, ViewerState } from '@anatomy-lab/viewer-core';

import { type MessageKey, useLocale, useT } from '../../../i18n';
import { COURSE_TYPES } from '@anatomy-lab/anatomy-domain';
import { catalogName, layerName, typeName } from '../../atlas/text';
import { structureName } from '../text';
import { Comparison } from './Comparison';
import { CompactCard } from './CompactCard';
import { RangeField, SmallButton } from './controls';
import { lateralities } from './lateralities';

interface SelectionPanelProps {
  viewer: AnatomyViewer;
  state: ViewerState;
  systems: AnatomicalSystem[] | undefined;
  regions: AnatomicalRegion[] | undefined;
}

/** El recorrido está activo si solo esta estructura está aislada con el resto translúcido. */
function courseActive(state: ViewerState, id: string): boolean {
  return (
    state.isolationMode === 'ghost' && state.isolated?.length === 1 && state.isolated[0] === id
  );
}

/** Ocultar, aislar, encuadrar, ver el recorrido y opacidad de la estructura seleccionada. */
function StructureActions({
  viewer,
  state,
  entry,
}: {
  viewer: AnatomyViewer;
  state: ViewerState;
  entry: StructureEntry;
}) {
  const t = useT();
  const reason = viewer.hiddenReason(entry.id);
  const opacity = state.structureOpacity[entry.id] ?? 1;
  const course = COURSE_TYPES.includes(entry.type);
  const tracing = courseActive(state, entry.id);
  return (
    <div className="space-y-3">
      {reason ? (
        <div className="flex flex-wrap items-center gap-2 rounded-lg bg-warning/10 px-2 py-1.5 text-sm text-warning">
          <span>{t(`viewer.selection.hiddenReasons.${reason}` as MessageKey)}</span>
          <SmallButton onClick={() => viewer.reveal(entry.id)}>
            {t('viewer.selection.show')}
          </SmallButton>
        </div>
      ) : null}
      {course ? (
        <div className="space-y-1">
          <SmallButton
            aria-pressed={tracing}
            onClick={() =>
              tracing ? viewer.clearIsolation() : viewer.isolate([entry.id], 'ghost')
            }
            className={tracing ? 'border-brand bg-brand/10' : 'border-brand/60'}
          >
            {t('viewer.selection.course')}
          </SmallButton>
          <p className="text-xs text-fg-muted">{t('viewer.selection.courseHelp')}</p>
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
    </div>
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
  const rows: [string, string][] = [
    [t('viewer.selection.type'), typeName(t, entry.type)],
    [t('viewer.selection.layer'), layerName(t, entry.layer)],
    [t('viewer.selection.laterality'), lateralities(t, entry)],
    // Estructura par pulsada en el modelo: qué lado era (ADR 0015).
    ...(state.pickedSide?.structureId === entry.id && entry.lateralities.length > 1
      ? [
          [t('viewer.selection.pickedSide'), t(`viewer.sides.${state.pickedSide.laterality}`)] as [
            string,
            string,
          ],
        ]
      : []),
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
      <StructureActions viewer={viewer} state={state} entry={entry} />
      {/* key: al cambiar de estructura se reinicia el resaltado de sus relaciones. */}
      <CompactCard key={entry.id} viewer={viewer} structureId={entry.id} />
    </div>
  );
}

/**
 * Panel derecho del visor: selección individual (4), resaltado (5), ocultar, aislar,
 * transparencia, recorrido, ficha compacta con sus relaciones y comparación (18).
 */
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
