/**
 * Similitud por trigramas de PostgreSQL (extensión pg_trgm) para la edición estática: la
 * búsqueda del atlas filtra y ordena como el backend (apps/anatomy/api/filters.py), que usa
 * `word_similarity`, `similarity` y el operador `%>` (ADR 0056).
 *
 * Puerto de contrib/pg_trgm/trgm_op.c (generate_trgm_only, calc_word_similarity,
 * iterate_word_similarity y cnt_sml), sin las opciones que el backend no usa (similitud
 * estricta y comodines). Los resultados se redondean a float4, como en PostgreSQL, para que
 * los empates y el umbral se comporten igual.
 */

/** Espacios que pg_trgm añade antes y después de cada palabra. */
const LPADDING = 2;
const RPADDING = 1;

/** Umbral por defecto de pg_trgm.word_similarity_threshold (el backend no lo cambia). */
export const WORD_SIMILARITY_THRESHOLD = 0.6;

/** Palabras: letras o dígitos seguidos (ISWORDCHR, t_isalnum en pg_trgm). */
const WORD = /[\p{L}\p{N}]+/gu;

/** CALCSML de pg_trgm: coincidencias / unión, en float4. */
function calcSimilarity(count: number, len1: number, len2: number): number {
  return Math.fround(count / (len1 + len2 - count));
}

/** Trigramas de cada palabra, en orden de aparición y con repeticiones (generate_trgm_only). */
export function trigramSequence(text: string): string[] {
  const trigrams: string[] = [];
  for (const [word] of text.matchAll(WORD)) {
    const chars = Array.from(' '.repeat(LPADDING) + word.toLowerCase() + ' '.repeat(RPADDING));
    for (let index = 0; index + 3 <= chars.length; index += 1) {
      trigrams.push(chars.slice(index, index + 3).join(''));
    }
  }
  return trigrams;
}

/** `similarity(a, b)`: trigramas comunes entre trigramas distintos de las dos cadenas. */
export function similarity(a: string, b: string): number {
  const first = new Set(trigramSequence(a));
  const second = new Set(trigramSequence(b));
  if (first.size === 0 || second.size === 0) {
    return 0;
  }
  let count = 0;
  for (const trigram of first) {
    if (second.has(trigram)) {
      count += 1;
    }
  }
  return calcSimilarity(count, first.size, second.size);
}

/**
 * `word_similarity(a, b)`: la mayor similitud entre los trigramas de `a` y los de cualquier
 * tramo continuo de `b` (calc_word_similarity sin WORD_SIMILARITY_STRICT).
 */
export function wordSimilarity(a: string, b: string): number {
  // Cada trigrama distinto recibe un número; `found` dice si aparece en `a`.
  const ids = new Map<string, number>();
  const found: boolean[] = [];
  for (const trigram of trigramSequence(a)) {
    if (!ids.has(trigram)) {
      ids.set(trigram, found.length);
      found.push(true);
    }
  }
  const firstLength = found.length;
  const indexes = trigramSequence(b).map((trigram) => {
    let id = ids.get(trigram);
    if (id === undefined) {
      id = found.length;
      ids.set(trigram, id);
      found.push(false);
    }
    return id;
  });
  return iterateWordSimilarity(indexes, found, firstLength);
}

/** Elemento de una lista de posiciones que existe por construcción. */
function at(values: readonly number[], position: number): number {
  const value = values[position];
  if (value === undefined) {
    throw new RangeError(`Posición ${position} fuera de la lista de trigramas.`);
  }
  return value;
}

/** iterate_word_similarity de pg_trgm, paso a paso (sin modo estricto ni corte por umbral). */
function iterateWordSimilarity(indexes: number[], found: boolean[], firstLength: number): number {
  const lastPosition = new Array<number>(found.length).fill(-1);
  let secondLength = 0;
  let count = 0;
  let lower = -1;
  let best = 0;

  for (const [position, index] of indexes.entries()) {
    const inFirst = found[index] === true;
    if (lower >= 0 || inFirst) {
      if (at(lastPosition, index) < 0) {
        secondLength += 1;
        if (inFirst) {
          count += 1;
        }
      }
      lastPosition[index] = position;
    }
    if (!inFirst) {
      continue;
    }

    const upper = position;
    if (lower === -1) {
      lower = position;
      secondLength = 1;
    }
    let current = calcSimilarity(count, firstLength, secondLength);

    // Mover el límite inferior también puede dar más similitud.
    let tmpCount = count;
    let tmpLength = secondLength;
    const previousLower = lower;
    for (let tmpLower = lower; tmpLower <= upper; tmpLower += 1) {
      const candidate = calcSimilarity(tmpCount, firstLength, tmpLength);
      if (candidate > current) {
        current = candidate;
        secondLength = tmpLength;
        lower = tmpLower;
        count = tmpCount;
      }
      const tmpIndex = at(indexes, tmpLower);
      if (at(lastPosition, tmpIndex) === tmpLower) {
        tmpLength -= 1;
        if (found[tmpIndex] === true) {
          tmpCount -= 1;
        }
      }
    }
    best = Math.max(best, current);

    for (let tmpLower = previousLower; tmpLower < lower; tmpLower += 1) {
      const tmpIndex = at(indexes, tmpLower);
      if (at(lastPosition, tmpIndex) === tmpLower) {
        lastPosition[tmpIndex] = -1;
      }
    }
  }
  return best;
}

/** El operador `texto %> término` del backend: `word_similarity(término, texto) >= 0,6`. */
export function wordSimilar(text: string, term: string): boolean {
  return wordSimilarity(term, text) >= WORD_SIMILARITY_THRESHOLD;
}
