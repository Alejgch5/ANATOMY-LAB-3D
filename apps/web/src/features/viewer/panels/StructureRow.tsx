import type { AnatomyViewer, StructureEntry, ViewerState } from '@anatomy-lab/viewer-core';

import { useLocale, useT } from '../../../i18n';
import { typeName } from '../../atlas/text';
import { structureName } from '../text';

/** Fila de una estructura: seleccionar (clic) o añadir a la comparación (+). */
export function StructureRow({
  viewer,
  state,
  entry,
}: {
  viewer: AnatomyViewer;
  state: ViewerState;
  entry: StructureEntry;
}) {
  const t = useT();
  const locale = useLocale();
  const name = structureName(entry, locale);
  const selected = state.selection.includes(entry.id);
  const hidden = viewer.hiddenReason(entry.id) !== null;
  return (
    <div className="flex items-center gap-1">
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
    </div>
  );
}
