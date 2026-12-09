import type { StructureEntry } from '@anatomy-lab/viewer-core';

import type { MessageKey, Translate } from '../../../i18n';

/** Lateralidades presentes de una estructura (izquierda, derecha...), traducidas. */
export function lateralities(t: Translate, entry: StructureEntry): string {
  return entry.lateralities
    .map((item) => t(`viewer.lateralities.${item}` as MessageKey))
    .join(', ');
}
