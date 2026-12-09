import { COMPARE_STYLES, SELECTED_STYLE } from '@anatomy-lab/viewer-core';

/** Color de resaltado de cada posición de la selección (la primera es la principal). */
export function selectionColor(index: number): string {
  return index === 0
    ? SELECTED_STYLE.color
    : (COMPARE_STYLES[(index - 1) % COMPARE_STYLES.length]?.color ?? SELECTED_STYLE.color);
}
