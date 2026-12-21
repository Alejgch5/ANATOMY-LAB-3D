import type { AttemptItem } from '@anatomy-lab/api-client';

import type { Locale } from '../../i18n';
import { localName } from '../atlas/text';

// Reglas compartidas con la app móvil.
export {
  formatClock,
  MODEL_KINDS,
  percent,
  QUESTION_KINDS,
  secondsUntil,
  stationDeadline,
} from '@anatomy-lab/anatomy-domain';

export function optionLabel(
  options: AttemptItem['options'],
  id: string | undefined,
  locale: Locale,
): string {
  const option = options.find((entry) => entry.id === id);
  return option ? localName(option.label, locale) : '';
}
