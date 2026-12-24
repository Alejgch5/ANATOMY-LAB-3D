/**
 * Normalización de textos de búsqueda, como apps/anatomy/services/text.py del backend: la
 * edición estática compara con los textos que este guardó ya normalizados.
 */

/** Bloques de marcas diacríticas combinables (las que unicodedata.combining no deja pasar). */
const COMBINING_BLOCKS: ReadonlyArray<readonly [number, number]> = [
  [0x0300, 0x036f],
  [0x1ab0, 0x1aff],
  [0x1dc0, 0x1dff],
  [0x20d0, 0x20ff],
  [0xfe20, 0xfe2f],
];

function isCombining(char: string): boolean {
  const code = char.codePointAt(0) ?? 0;
  return COMBINING_BLOCKS.some(([first, last]) => code >= first && code <= last);
}
const LEADING_TAG = /^\[[^\]]*\]\s*/;

/** `str.casefold()` de Python: minúsculas más los pliegues que `toLowerCase` no hace. */
function casefold(text: string): string {
  return text.toLowerCase().replace(/ß/g, 'ss').replace(/ς/g, 'σ').replace(/ſ/g, 's');
}

/** normalize_search: «Músculo  Bíceps» → «musculo biceps». */
export function normalizeSearch(text: string): string {
  return Array.from(casefold(text).normalize('NFKD'))
    .filter((char) => !isCombining(char))
    .join('')
    .split(/\s+/u)
    .filter(Boolean)
    .join(' ');
}

/** glossary_key: el texto normalizado sin una etiqueta inicial entre corchetes. */
export function glossaryKey(text: string): string {
  return normalizeSearch(text).replace(LEADING_TAG, '');
}

/** `str.split()` de Python: palabras separadas por espacios, sin vacías. */
export function words(text: string): string[] {
  return text.split(/\s+/u).filter(Boolean);
}
