import { COMPARE_STYLES, SELECTED_STYLE, type StructureEntry } from '@anatomy-lab/viewer-core';
import { describe, expect, it } from 'vitest';

import { selectionColor } from './panels/colors';
import { formatBytes, matchesSearch, structureName } from './text';

const entry: StructureEntry = {
  id: 'id-1',
  code: 'FIC-1',
  name: {
    es: '[FICTICIO] Músculo de ejemplo',
    en: '[FICTITIOUS] Example muscle',
    la: 'Musculus fictus',
  },
  type: 'MUSCLE',
  layer: 'MUSCLES',
  lateralities: ['LEFT'],
  systems: ['muscular'],
  regions: ['arm'],
  version: 1,
  nodes: ['muscle_example_L'],
};

describe('textos del visor', () => {
  it('usa el nombre del idioma y cae al código', () => {
    expect(structureName(entry, 'en')).toBe('[FICTITIOUS] Example muscle');
    expect(structureName({ ...entry, name: { es: '', en: '', la: '' } }, 'es')).toBe('FIC-1');
  });

  it('busca sin distinguir mayúsculas ni tildes, también en latín y por código', () => {
    expect(matchesSearch(entry, 'musculo')).toBe(true);
    expect(matchesSearch(entry, 'fictus')).toBe(true);
    expect(matchesSearch(entry, 'fic-1')).toBe(true);
    expect(matchesSearch(entry, '')).toBe(true);
    expect(matchesSearch(entry, 'nervio')).toBe(false);
  });

  it('formatea tamaños de archivo', () => {
    expect(formatBytes(null, 'es')).toBe('—');
    expect(formatBytes(512, 'es')).toBe('512 B');
    expect(formatBytes(188764, 'es')).toBe('184,3 KB');
    expect(formatBytes(5 * 1048576, 'en')).toBe('5 MB');
  });

  it('asigna a cada posición de la selección el color del resaltado', () => {
    expect(selectionColor(0)).toBe(SELECTED_STYLE.color);
    expect(selectionColor(1)).toBe(COMPARE_STYLES[0]?.color);
    expect(selectionColor(4)).toBe(COMPARE_STYLES[0]?.color);
  });
});
