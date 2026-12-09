import { describe, expect, it } from 'vitest';

import { type MessageKey, translate } from '../../i18n';
import { catalogName, choiceName, layerName, localName, normalizeSearch, typeName } from './text';

const t = (key: MessageKey) => translate('es', key);

describe('textos del atlas', () => {
  it('usa el texto del idioma y cae al español o al valor de respaldo', () => {
    expect(localName({ es: 'Músculo', en: 'Muscle' }, 'en')).toBe('Muscle');
    expect(localName({ es: 'Hueso', en: '' }, 'en')).toBe('Hueso');
    expect(localName({ es: '', en: '' }, 'en', 'FIC-9')).toBe('FIC-9');
    expect(localName(null, 'es', 'FIC-1')).toBe('FIC-1');
  });

  it('normaliza las búsquedas sin mayúsculas ni tildes', () => {
    expect(normalizeSearch('  MÚSCULO ')).toBe('musculo');
  });

  it('traduce capas, tipos y valores de catálogo, y deja el código si es desconocido', () => {
    expect(layerName(t, 'BONES')).toBe('Huesos');
    expect(layerName(t, null)).toBe('Sin capa (contexto)');
    expect(typeName(t, 'MUSCLE')).toBe('Músculo');
    expect(typeName(t, 'DESCONOCIDO')).toBe('DESCONOCIDO');
    expect(choiceName(t, 'fiberTypes', 'MIXED')).toBe('Mixto');
    expect(choiceName(t, 'synovialSubtypes', 'HINGE')).toBe('Gínglimo (en bisagra)');
    expect(choiceName(t, 'modalities', 'NUEVA')).toBe('NUEVA');
  });

  it('nombra sistemas y regiones con el catálogo de la API', () => {
    const catalog = [
      {
        code: 'muscular',
        name: { es: 'Sistema muscular', en: 'Muscular system', la: '' },
        description: { es: '', en: '' },
        display_order: 1,
        structure_count: 1,
      },
    ];
    expect(catalogName(catalog, 'muscular', 'en')).toBe('Muscular system');
    expect(catalogName(catalog, 'otro', 'es')).toBe('otro');
    expect(catalogName(undefined, 'muscular', 'es')).toBe('muscular');
  });
});
