import type { ChoiceGroup, SectionValue } from '@anatomy-lab/anatomy-domain';
import type { AnatomicalRegion, AnatomicalSystem, StructureCard } from '@anatomy-lab/api-client';

import { type Locale, localized, type MessageKey, type Translate } from '../../i18n';

/** Traduce una clave construida a partir de un valor; si no existe, devuelve el valor. */
function translated(t: Translate, key: string, fallback: string): string {
  const text = t(key as MessageKey);
  return text === key ? fallback : text;
}

export function typeName(t: Translate, type: string): string {
  return translated(t, `types.${type}`, type);
}

export function choiceName(t: Translate, group: ChoiceGroup, value: string): string {
  return translated(t, `atlas.choices.${group}.${value}`, value);
}

export function layerName(t: Translate, layer: string | null): string {
  return translated(t, `viewer.layerNames.${layer ?? 'UNASSIGNED'}`, layer ?? '');
}

export function valueText(t: Translate, value: SectionValue): string {
  return value.kind === 'choice' ? choiceName(t, value.group, value.value) : value.value;
}

export function preferredName(card: StructureCard, locale: Locale): string {
  return (
    localized({ es: card.names.es.preferred, en: card.names.en.preferred }, locale) || card.code
  );
}

export function catalogName(
  catalog: readonly (AnatomicalSystem | AnatomicalRegion)[] | undefined,
  code: string,
  locale: Locale,
): string {
  const item = catalog?.find((entry) => entry.code === code);
  return item ? localized(item.name, locale) || code : code;
}
