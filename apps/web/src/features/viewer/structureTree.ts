import type { AnatomicalRegion } from '@anatomy-lab/api-client';
import type { StructureEntry } from '@anatomy-lab/viewer-core';

/** Nodo del árbol anatómico: una región con sus subregiones y sus estructuras del modelo. */
export interface TreeNode {
  /** Código de la región ('' = estructuras sin región). */
  code: string;
  region: AnatomicalRegion | null;
  children: TreeNode[];
  structures: StructureEntry[];
}

/**
 * Árbol anatómico del modelo cargado: cada estructura cuelga de su región principal (la
 * primera del manifiesto) y cada región, de su región padre del catálogo. Solo aparecen las
 * regiones con estructuras y sus antepasados.
 */
export function buildStructureTree(
  structures: readonly StructureEntry[],
  regions: readonly AnatomicalRegion[] | undefined,
  nameOf: (entry: StructureEntry) => string,
): TreeNode[] {
  const catalog = new Map((regions ?? []).map((region) => [region.code, region]));
  const nodes = new Map<string, TreeNode>();
  const roots: TreeNode[] = [];

  const nodeFor = (code: string): TreeNode => {
    const existing = nodes.get(code);
    if (existing) return existing;
    const region = catalog.get(code) ?? null;
    const node: TreeNode = { code, region, children: [], structures: [] };
    nodes.set(code, node);
    const parent = region?.parent;
    if (parent && catalog.has(parent) && parent !== code) nodeFor(parent).children.push(node);
    else roots.push(node);
    return node;
  };

  for (const entry of structures) nodeFor(entry.regions[0] ?? '').structures.push(entry);

  const order = (node: TreeNode) => node.region?.display_order ?? Number.MAX_SAFE_INTEGER;
  const sort = (list: TreeNode[]) => {
    list.sort((a, b) => order(a) - order(b) || a.code.localeCompare(b.code));
    for (const node of list) {
      node.structures.sort((a, b) => nameOf(a).localeCompare(nameOf(b)));
      sort(node.children);
    }
  };
  sort(roots);
  return roots;
}

/** Número de estructuras de un nodo y de todos sus descendientes. */
export function countStructures(node: TreeNode): number {
  return (
    node.structures.length + node.children.reduce((sum, child) => sum + countStructures(child), 0)
  );
}
