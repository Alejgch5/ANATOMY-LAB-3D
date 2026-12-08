import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { usePreferencesStore } from '../stores/preferencesStore';
import { catalogs, translate, useT, type MessageKey } from '.';

function leafKeys(tree: object, prefix = ''): string[] {
  return Object.entries(tree).flatMap(([key, value]: [string, unknown]) =>
    typeof value === 'string' ? [`${prefix}${key}`] : leafKeys(value as object, `${prefix}${key}.`),
  );
}

function placeholders(text: string): string[] {
  return [...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1] ?? '').sort();
}

describe('catálogos de idioma', () => {
  const keys = leafKeys(catalogs.es) as MessageKey[];

  it('español e inglés tienen exactamente las mismas claves', () => {
    expect(leafKeys(catalogs.en).sort()).toEqual([...keys].sort());
  });

  it('ningún texto está vacío y los marcadores coinciden entre idiomas', () => {
    for (const key of keys) {
      const spanish = translate('es', key);
      const english = translate('en', key);
      expect(spanish.trim(), key).not.toBe('');
      expect(english.trim(), key).not.toBe('');
      expect(placeholders(english), key).toEqual(placeholders(spanish));
    }
  });
});

describe('translate', () => {
  it('interpola los valores', () => {
    expect(translate('es', 'dashboard.welcome', { name: 'Ana' })).toBe('Hola, Ana');
    expect(translate('en', 'auth.validation.passwordLength', { min: 10 })).toBe(
      'The password must be at least 10 characters long.',
    );
  });

  it('deja intactos los marcadores sin valor', () => {
    expect(translate('es', 'dashboard.welcome', {})).toBe('Hola, {name}');
  });

  it('devuelve la clave si no existe o no es un texto', () => {
    expect(translate('es', 'no.existe' as MessageKey)).toBe('no.existe');
    expect(translate('es', 'auth.login' as MessageKey)).toBe('auth.login');
  });
});

describe('useT', () => {
  it('sigue el idioma elegido por el usuario', () => {
    const { result } = renderHook(() => useT());
    expect(result.current('nav.login')).toBe('Iniciar sesión');

    act(() => usePreferencesStore.getState().setLocale('en'));

    expect(result.current('nav.login')).toBe('Sign in');
  });
});
