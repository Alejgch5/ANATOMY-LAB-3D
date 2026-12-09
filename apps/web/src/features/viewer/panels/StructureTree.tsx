import type { AnatomicalRegion } from '@anatomy-lab/api-client';
import type { AnatomyViewer, StructureEntry, ViewerState } from '@anatomy-lab/viewer-core';
import { useState } from 'react';

import { useLocale, useT } from '../../../i18n';
import { localName } from '../../atlas/text';
import { buildStructureTree, countStructures, type TreeNode } from '../structureTree';
import { structureName } from '../text';
import { StructureRow } from './StructureRow';

interface TreeProps {
  viewer: AnatomyViewer;
  state: ViewerState;
}

function Branch({ node, viewer, state }: TreeProps & { node: TreeNode }) {
  const t = useT();
  const locale = useLocale();
  const [open, setOpen] = useState(true);
  const label = node.region
    ? localName(node.region.name, locale, node.code)
    : node.code || t('viewer.structures.noRegion');
  return (
    <li>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="flex w-full items-center gap-1.5 rounded-lg px-1.5 py-1 text-left text-sm font-semibold hover:bg-surface-muted"
      >
        <span aria-hidden="true" className="w-3 text-fg-muted">
          {open ? '▾' : '▸'}
        </span>
        <span className="min-w-0 flex-1 truncate">{label}</span>
        <span className="text-xs font-normal text-fg-muted">{countStructures(node)}</span>
      </button>
      {open ? (
        <ul className="ml-2.5 space-y-0.5 border-l border-border pl-2">
          {node.children.map((child) => (
            <Branch key={child.code} node={child} viewer={viewer} state={state} />
          ))}
          {node.structures.map((entry) => (
            <li key={entry.id}>
              <StructureRow viewer={viewer} state={state} entry={entry} />
            </li>
          ))}
        </ul>
      ) : null}
    </li>
  );
}

/** Árbol anatómico: regiones del catálogo con las estructuras del modelo. */
export function StructureTree({
  viewer,
  state,
  entries,
  regions,
}: TreeProps & { entries: readonly StructureEntry[]; regions: AnatomicalRegion[] | undefined }) {
  const t = useT();
  const locale = useLocale();
  const tree = buildStructureTree(entries, regions, (entry) => structureName(entry, locale));
  return (
    <ul aria-label={t('viewer.structures.viewTree')} className="space-y-1">
      {tree.map((node) => (
        <Branch key={node.code} node={node} viewer={viewer} state={state} />
      ))}
    </ul>
  );
}
