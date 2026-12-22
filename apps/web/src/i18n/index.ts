import { useCallback } from 'react';

import { usePreferencesStore, type Locale } from '../stores/preferencesStore';
import { en } from './messages/en';
import { es, type Messages } from './messages/es';

export type { Locale };

export const catalogs: Record<Locale, Messages> = { es, en };

/**
 * Texto que depende de una cantidad («1 paso», «4 pasos»): la forma se elige con
 * `Intl.PluralRules` a partir del valor `count`. Español e inglés solo distinguen `one`
 * (exactamente una unidad) y `other` (el resto, también 0).
 */
export type PluralText = { readonly one: string; readonly other: string };

type MessageTree = { readonly [key: string]: string | MessageTree };

/** Claves con notación de puntos de todos los textos ("auth.login.title"...). */
type Leaves<T, Prefix extends string = ''> = {
  [K in keyof T & string]: T[K] extends string | PluralText
    ? `${Prefix}${K}`
    : Leaves<T[K], `${Prefix}${K}.`>;
}[keyof T & string];

export type MessageKey = Leaves<Messages>;
export type TranslationValues = Record<string, string | number>;
export type Translate = (key: MessageKey, values?: TranslationValues) => string;

export function isPluralText(node: unknown): node is PluralText {
  return (
    typeof node === 'object' &&
    node !== null &&
    typeof (node as Partial<PluralText>).one === 'string' &&
    typeof (node as Partial<PluralText>).other === 'string'
  );
}

const pluralRules = new Map<Locale, Intl.PluralRules>();

function pluralForm(locale: Locale, text: PluralText, count: unknown): string {
  let rules = pluralRules.get(locale);
  if (!rules) {
    rules = new Intl.PluralRules(locale);
    pluralRules.set(locale, rules);
  }
  return rules.select(Number(count)) === 'one' ? text.one : text.other;
}

/**
 * Traduce una clave e interpola los valores {nombre}; en los textos con plural, `count`
 * elige la forma. Devuelve la clave si no existe.
 */
export function translate(locale: Locale, key: MessageKey, values?: TranslationValues): string {
  let node: string | MessageTree | undefined = catalogs[locale];
  for (const part of key.split('.')) {
    node = typeof node === 'object' ? node[part] : undefined;
  }
  if (isPluralText(node)) {
    node = pluralForm(locale, node, values?.count);
  }
  if (typeof node !== 'string') {
    return key;
  }
  if (!values) {
    return node;
  }
  return node.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in values ? String(values[name]) : match,
  );
}

/** Hook de traducción ligado al idioma elegido por el usuario. */
export function useT(): Translate {
  const locale = usePreferencesStore((state) => state.locale);
  return useCallback<Translate>((key, values) => translate(locale, key, values), [locale]);
}

export function useLocale(): Locale {
  return usePreferencesStore((state) => state.locale);
}
