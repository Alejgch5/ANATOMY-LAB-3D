import { catalogs, formatBytes, formatDateTime, formatNumber, localized, translate } from '.';

type Tree = { [key: string]: string | Tree };

function keys(tree: Tree, prefix = ''): string[] {
  return Object.entries(tree).flatMap(([key, value]) =>
    typeof value === 'string' ? [`${prefix}${key}`] : keys(value, `${prefix}${key}.`),
  );
}

describe('textos de la app', () => {
  it('el inglés tiene exactamente las mismas claves que el español', () => {
    expect(keys(catalogs.en as unknown as Tree)).toEqual(keys(catalogs.es as unknown as Tree));
  });

  it('interpola valores y elige el plural', () => {
    expect(translate('es', 'explore.searchHint', { min: 2 })).toBe(
      'Escribe al menos 2 caracteres.',
    );
    expect(translate('es', 'common.structures', { count: 1 })).toBe('1 estructura');
    expect(translate('es', 'common.structures', { count: 0 })).toBe('0 estructuras');
    expect(translate('en', 'common.structures', { count: 3 })).toBe('3 structures');
    expect(translate('es', 'explore.noResults', { other: 'x' })).toBe(
      'No hay estructuras que coincidan con «{query}».',
    );
  });

  it('comparte el vocabulario del atlas con la web', () => {
    expect(translate('es', 'atlas.card.sections.innervation')).toBe('Inervación');
    expect(translate('en', 'atlas.card.sections.innervation')).toBe('Innervation');
  });

  it('devuelve la clave si no existe', () => {
    expect(translate('es', 'no.existe' as never)).toBe('no.existe');
    expect(translate('es', 'common' as never)).toBe('common');
  });
});

describe('formatos', () => {
  it('texto en el idioma de la interfaz con el español como respaldo', () => {
    expect(localized({ es: 'Húmero', en: 'Humerus' }, 'en')).toBe('Humerus');
    expect(localized({ es: 'Húmero', en: '' }, 'en')).toBe('Húmero');
    expect(localized({ es: '', en: 'Humerus' }, 'es')).toBe('Humerus');
    expect(localized(null, 'es')).toBe('');
  });

  it('números y tamaños', () => {
    expect(formatNumber(2415, 'es')).toBe('2415');
    expect(formatNumber(12345, 'es')).toBe('12.345');
    expect(formatNumber(12345, 'en')).toBe('12,345');
    expect(formatBytes(512, 'es')).toBe('512 B');
    expect(formatBytes(1957948, 'es')).toBe('1,9 MB');
    expect(formatBytes(23612472, 'en')).toBe('23 MB');
  });

  it('fecha y hora locales', () => {
    // Hora local de la máquina de pruebas: se construye la fecha con hora local.
    const iso = new Date(2026, 11, 21, 9, 5).toISOString();
    expect(formatDateTime(iso, 'es')).toBe('21/12/2026 09:05');
    expect(formatDateTime(iso, 'en')).toBe('2026-12-21 09:05');
    expect(formatDateTime('no-es-fecha', 'es')).toBe('no-es-fecha');
  });
});
