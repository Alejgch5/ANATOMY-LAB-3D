// Solo tipos de viewer-core: este módulo también lo usa la lista de modelos, que no debe
// arrastrar Three.js al paquete principal.
import type { StructureEntry } from '@anatomy-lab/viewer-core';

import type { Locale } from '../../i18n';
import { localName, normalizeSearch } from '../atlas/text';

export function structureName(entry: StructureEntry, locale: Locale): string {
  return localName(entry.name, locale, entry.code);
}

export function matchesSearch(entry: StructureEntry, query: string): boolean {
  const needle = normalizeSearch(query);
  if (!needle) return true;
  return [entry.name.es, entry.name.en, entry.name.la, entry.code].some((value) =>
    normalizeSearch(value).includes(needle),
  );
}

export function formatBytes(bytes: number | null | undefined, locale: Locale): string {
  if (bytes === null || bytes === undefined) return '—';
  const units = ['B', 'KB', 'MB', 'GB'];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  const digits = unit === 0 ? 0 : 1;
  return `${new Intl.NumberFormat(locale, { maximumFractionDigits: digits }).format(value)} ${units[unit]}`;
}
