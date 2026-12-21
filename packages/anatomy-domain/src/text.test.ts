import { describe, expect, it } from 'vitest';

import { paragraphs } from './text';

describe('paragraphs', () => {
  it('separa por líneas en blanco y descarta los vacíos', () => {
    expect(paragraphs('Uno.\nsigue\n\n  Dos.  \n \n\nTres.')).toEqual([
      'Uno.\nsigue',
      'Dos.',
      'Tres.',
    ]);
    expect(paragraphs('   ')).toEqual([]);
  });
});
