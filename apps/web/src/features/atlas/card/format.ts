import type { StructureCard } from '@anatomy-lab/api-client';

import type { Locale, Translate } from '../../../i18n';
import { choiceName, localName } from '../text';
import type { SectionValue } from '@anatomy-lab/anatomy-domain';

/** Texto de un valor de la ficha: los de catálogo se traducen; los literales, tal cual. */
export function valueText(t: Translate, value: SectionValue): string {
  return value.kind === 'choice' ? choiceName(t, value.group, value.value) : value.value;
}

/** Nombre preferido de la ficha en el idioma de la interfaz (o en español, o el código). */
export function preferredName(card: StructureCard, locale: Locale): string {
  return localName({ es: card.names.es.preferred, en: card.names.en.preferred }, locale, card.code);
}
