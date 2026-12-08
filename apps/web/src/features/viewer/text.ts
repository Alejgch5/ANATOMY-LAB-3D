import type { AnatomicalRegion, AnatomicalSystem } from '@anatomy-lab/api-client';
// Solo tipos de viewer-core: este módulo también lo usa la lista de modelos, que no debe
// arrastrar Three.js al paquete principal.
import type { LayerKey, StructureEntry, TrilingualName } from '@anatomy-lab/viewer-core';

import type { Locale, MessageKey, Translate } from '../../i18n';

/** Nombre en el idioma de la interfaz; si falta, en español; si no, el código. */
export function localName(name: TrilingualName, locale: Locale, fallback = ''): string {
  return name[locale] || name.es || fallback;
}

export function structureName(entry: StructureEntry, locale: Locale): string {
  return localName(entry.name, locale, entry.code);
}

export function layerName(t: Translate, layer: LayerKey | null): string {
  return t(`viewer.layers.names.${layer ?? 'UNASSIGNED'}` as MessageKey);
}

export function typeName(t: Translate, type: string): string {
  const key = `viewer.types.${type}` as MessageKey;
  const text = t(key);
  return text === key ? type : text;
}

type Catalog = readonly (AnatomicalSystem | AnatomicalRegion)[] | undefined;

/** Nombre de un sistema o una región a partir de su código (catálogo de la API). */
export function catalogName(catalog: Catalog, code: string, locale: Locale): string {
  const item = catalog?.find((entry) => entry.code === code);
  return item ? localName(item.name, locale, code) : code;
}

/** Normaliza para buscar sin distinguir mayúsculas ni tildes. */
export function normalizeSearch(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();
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
