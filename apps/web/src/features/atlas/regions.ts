import type { AnatomicalRegion } from '@anatomy-lab/api-client';

/** Región con sus subregiones (el catálogo llega plano, con el código del padre). */
export interface RegionNode {
  region: AnatomicalRegion;
  children: RegionNode[];
}

function byOrder(a: AnatomicalRegion, b: AnatomicalRegion): number {
  return a.display_order - b.display_order || a.code.localeCompare(b.code);
}

/** Árbol de regiones ordenado por display_order. Un padre desconocido se trata como raíz. */
export function regionTree(regions: readonly AnatomicalRegion[]): RegionNode[] {
  const codes = new Set(regions.map((region) => region.code));
  const build = (parent: string | null): RegionNode[] =>
    regions
      .filter((region) =>
        parent === null
          ? region.parent === null || !codes.has(region.parent)
          : region.parent === parent,
      )
      .sort(byOrder)
      .map((region) => ({ region, children: build(region.code) }));
  return build(null);
}

/** Cadena desde la región raíz hasta ``code`` (incluida). Vacía si no existe. */
export function regionPath(regions: readonly AnatomicalRegion[], code: string): AnatomicalRegion[] {
  const byCode = new Map(regions.map((region) => [region.code, region]));
  const path: AnatomicalRegion[] = [];
  let current = byCode.get(code);
  while (current && !path.includes(current)) {
    path.unshift(current);
    current = current.parent ? byCode.get(current.parent) : undefined;
  }
  return path;
}

export function subregions(regions: readonly AnatomicalRegion[], code: string): AnatomicalRegion[] {
  return regions.filter((region) => region.parent === code).sort(byOrder);
}
