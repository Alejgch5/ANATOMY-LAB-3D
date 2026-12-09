import type { AnatomicalRegion, AnatomicalSystem, StructureType } from '@anatomy-lab/api-client';

import type { Locale, MessageKey, Translate } from '../../i18n';

/** Texto con versión en español e inglés (nombres trilingües incluidos). */
export interface LocalizedText {
  es: string;
  en: string;
}

/** Texto en el idioma de la interfaz; si falta, en español; si no, el valor de respaldo. */
export function localName(
  text: LocalizedText | null | undefined,
  locale: Locale,
  fallback = '',
): string {
  return text?.[locale] || text?.es || fallback;
}

export function layerName(t: Translate, layer: string | null): string {
  return t(`viewer.layers.names.${layer ?? 'UNASSIGNED'}` as MessageKey);
}

/** Traduce una clave y, si no existe, devuelve el valor original (p. ej., un código nuevo). */
function translated(t: Translate, key: string, value: string): string {
  const text = t(key as MessageKey);
  return text === key ? value : text;
}

export function typeName(t: Translate, type: string): string {
  return translated(t, `viewer.types.${type}`, type);
}

export type ChoiceGroup =
  | 'fiberTypes'
  | 'boneShapes'
  | 'jointClasses'
  | 'synovialSubtypes'
  | 'ligamentTypes'
  | 'landmarkTypes'
  | 'modalities'
  | 'externalIds'
  | 'hierarchy';

/** Nombre de un valor de catálogo del modelo anatómico (tipo de fibra, de articulación...). */
export function choiceName(t: Translate, group: ChoiceGroup, value: string): string {
  return translated(t, `atlas.choices.${group}.${value}`, value);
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

/** Tipos de estructura en el orden del modelo de datos (filtros del atlas). */
export const STRUCTURE_TYPES: readonly StructureType[] = [
  'MUSCLE',
  'NERVE',
  'BONE',
  'JOINT',
  'ARTERY',
  'VEIN',
  'ORGAN',
  'LIGAMENT',
  'CARTILAGE',
  'TENDON',
  'FASCIA',
  'GLAND',
  'LYMPH_NODE',
  'VESSEL',
  'TISSUE',
  'PLEXUS',
  'GANGLION',
  'NUCLEUS',
  'TRACT',
  'MEMBRANE',
  'SPACE',
  'COMPARTMENT',
];
