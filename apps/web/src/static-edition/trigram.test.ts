import { describe, expect, it } from 'vitest';

import { similarity, trigramSequence, wordSimilar, wordSimilarity } from './trigram';

// Valores de PostgreSQL 17 con pg_trgm (SELECT word_similarity(a, b), similarity(b, a), b %> a),
// tal como los imprime: el float4 más corto que lo identifica.
const POSTGRES: ReadonlyArray<[string, string, number, number, boolean]> = [
  ['biceps', 'musculo biceps braquial biceps brachii muscle', 1, 0.22580644, true],
  ['bicpes', 'musculo biceps braquial biceps brachii muscle', 0.42857143, 0.08571429, false],
  ['femr', 'femur thigh bone os femoris fma24474', 0.6, 0.08571429, true],
  ['humero', 'humero humerus', 1, 0.7, true],
  ['nervio mediano', 'nervio mediano median nerve nervus medianus', 1, 0.65217394, true],
  ['mediano nervio', 'nervio mediano median nerve nervus medianus', 1, 0.65217394, true],
  ['arteria', 'vena cava superior superior vena cava', 0.125, 0.03846154, false],
  ['c7', 'septima vertebra cervical vertebra c7', 1, 0.10714286, true],
  ['a', 'a', 1, 1, true],
  ['', 'algo', 0, 0, false],
  ['algo', '', 0, 0, false],
  ['--', 'musculo', 0, 0, false],
  ['aaaa', 'aaaa aaaa aaa', 1, 1, true],
  ['abcabc', 'xabcabcabcx abc', 0.75, 0.54545456, true],
  [
    'ventriculo izquierdo',
    'ventriculo derecho del corazon right ventricle',
    0.52380955,
    0.22916667,
    false,
  ],
  ['radio cubito', 'cubito ulna radio radius', 0.7222222, 0.61904764, true],
  [
    'esternocleidomastoideo',
    'musculo esternocleidomastoideo sternocleidomastoid',
    1,
    0.6764706,
    true,
  ],
];

describe('pg_trgm', () => {
  it('trigramas de cada palabra con dos espacios delante y uno detrás', () => {
    expect(trigramSequence('Hueso c7')).toEqual([
      '  h',
      ' hu',
      'hue',
      'ues',
      'eso',
      'so ',
      '  c',
      ' c7',
      'c7 ',
    ]);
    expect(trigramSequence(' -- ')).toEqual([]);
  });

  it.each(POSTGRES)('«%s» en «%s» como PostgreSQL', (a, b, word, sim, operator) => {
    expect(wordSimilarity(a, b)).toBe(Math.fround(word));
    expect(similarity(b, a)).toBe(Math.fround(sim));
    expect(wordSimilar(b, a)).toBe(operator);
  });
});
