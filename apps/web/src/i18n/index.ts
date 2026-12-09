import { useCallback } from 'react';

import { usePreferencesStore, type Locale } from '../stores/preferencesStore';
import { en } from './messages/en';
import { es, type Messages } from './messages/es';

export type { Locale };

export const catalogs: Record<Locale, Messages> = { es, en };

type MessageTree = { readonly [key: string]: string | MessageTree };

/** Claves con notación de puntos de todos los textos ("auth.login.title"...). */
type Leaves<T, Prefix extends string = ''> = {
  [K in keyof T & string]: T[K] extends string ? `${Prefix}${K}` : Leaves<T[K], `${Prefix}${K}.`>;
}[keyof T & string];

export type MessageKey = Leaves<Messages>;
export type TranslationValues = Record<string, string | number>;
export type Translate = (key: MessageKey, values?: TranslationValues) => string;

/** Traduce una clave e interpola los valores {nombre}. Devuelve la clave si no existe. */
export function translate(locale: Locale, key: MessageKey, values?: TranslationValues): string {
  let node: string | MessageTree | undefined = catalogs[locale];
  for (const part of key.split('.')) {
    node = typeof node === 'object' ? node[part] : undefined;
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
