import { describe, expect, it } from 'vitest';

import { glossaryKey, normalizeSearch, words } from './normalize';

// Los mismos resultados que apps/anatomy/services/text.py del backend.
describe('normalización de búsquedas', () => {
  it.each([
    ['Músculo  Bíceps', 'musculo biceps'],
    ['  ÑANDÚ\tcorazón\n', 'nandu corazon'],
    ['Straße', 'strasse'],
    ['ﬁbula', 'fibula'],
    ['', ''],
  ])('normalize_search(%j) = %j', (text, expected) => {
    expect(normalizeSearch(text)).toBe(expected);
  });

  it('glossary_key quita la etiqueta inicial entre corchetes', () => {
    expect(glossaryKey('[FICTICIO] Músculo de ejemplo')).toBe('musculo de ejemplo');
    expect(glossaryKey('Músculo [lateral]')).toBe('musculo [lateral]');
  });

  it('words separa como str.split() de Python', () => {
    expect(words('  a  b\tc ')).toEqual(['a', 'b', 'c']);
    expect(words('   ')).toEqual([]);
  });
});
