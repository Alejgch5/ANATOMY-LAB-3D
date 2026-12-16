import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { usePreferencesStore } from '../stores/preferencesStore';
import { catalogs, isPluralText, type PluralText, translate, useT, type MessageKey } from '.';

type Leaf = [key: string, text: string | PluralText];

/** Textos de un catálogo con su clave; un texto con plural es una sola hoja. */
function leaves(tree: object, prefix = ''): Leaf[] {
  return Object.entries(tree).flatMap(([key, value]: [string, unknown]): Leaf[] =>
    typeof value === 'string' || isPluralText(value)
      ? [[`${prefix}${key}`, value]]
      : leaves(value as object, `${prefix}${key}.`),
  );
}

const leafKeys = (tree: object) => leaves(tree).map(([key]) => key);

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

  it('los textos con plural tienen las dos formas, con los mismos marcadores, en ambos idiomas', () => {
    const english = new Map(leaves(catalogs.en));
    const plurals = leaves(catalogs.es).filter((leaf): leaf is [string, PluralText] =>
      isPluralText(leaf[1]),
    );
    expect(plurals.map(([key]) => key)).toContain('learning.steps');
    for (const [key, spanish] of plurals) {
      const translation = english.get(key);
      expect(isPluralText(translation), key).toBe(true);
      const expected = placeholders(spanish.one);
      expect(expected, key).toContain('count');
      const { one, other } = translation as PluralText;
      for (const text of [spanish.other, one, other]) {
        expect(placeholders(text), key).toEqual(expected);
      }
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

  it('elige la forma del plural según count', () => {
    expect(translate('es', 'learning.steps', { count: 1 })).toBe('1 paso');
    expect(translate('es', 'learning.steps', { count: 4 })).toBe('4 pasos');
    expect(translate('es', 'learning.steps', { count: 0 })).toBe('0 pasos');
    expect(translate('en', 'learning.steps', { count: 1 })).toBe('1 step');
    expect(translate('es', 'learning.progress.timesStudied', { count: 1 })).toBe('1 vez');
    expect(translate('en', 'learning.progress.timesStudied', { count: 3 })).toBe('3 times');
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
